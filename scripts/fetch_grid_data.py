#!/usr/bin/env python3
"""Download the official GRID LoL data and reduce it to a training game list.

The GRID starter repository (https://github.com/cloud9esports/stl-hackathon-2026-grid-starter)
ships one compressed JSON-Lines file per series. Its licence allows using the data to
build a hackathon project but forbids redistribution, so this script writes everything
under `local/grid/`, which is git-ignored.

Output: local/grid/train-games.json
  [{"season": "2025", "event": "LCK - Split 2 2025",
    "blue": ["Skarner", ...5 ddragon ids], "red": [...], "blueWon": true}, ...]

Usage:
  python3 scripts/fetch_grid_data.py                 # all series (about 370 MB)
  python3 scripts/fetch_grid_data.py --limit 100     # first 100 series, quick check
"""
import argparse
import csv
import io
import json
import os
import re
import sys
import urllib.request
import zstandard

BASE = 'https://raw.githubusercontent.com/cloud9esports/stl-hackathon-2026-grid-starter/main/'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'local', 'grid')
KEYS = (b'team-picked-character', b'team-banned-character', b'team-won-game')


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return path
    urllib.request.urlretrieve(url, path)
    return path


def parse_series(path):
    """Return {gameId: {'winner': teamId, 'draft': [(seq, type, team, champ)]}}."""
    games = {}
    decompressor = zstandard.ZstdDecompressor()
    with open(path, 'rb') as handle:
        reader = decompressor.stream_reader(handle)
        buffer = b''
        while True:
            chunk = reader.read(1 << 20)
            if not chunk:
                break
            buffer += chunk
            for line in buffer.split(b'\n')[:-1]:
                if not any(key in line for key in KEYS):
                    continue
                try:
                    envelope = json.loads(line)
                except json.JSONDecodeError:
                    continue
                for event in envelope.get('events', []):
                    kind = event.get('type')
                    if kind == 'team-won-game':
                        game_id = (event.get('target') or {}).get('id')
                        winner = (event.get('actor') or {}).get('id')
                        if game_id and winner:
                            games.setdefault(game_id, {'winner': winner, 'draft': []})['winner'] = winner
                    elif kind in ('team-picked-character', 'team-banned-character'):
                        for game in (event.get('seriesStateDelta') or {}).get('games', []) or []:
                            game_id = game.get('id')
                            if not game_id:
                                continue
                            entry = games.setdefault(game_id, {'winner': None, 'draft': []})
                            for action in game.get('draftActions', []) or []:
                                entry['draft'].append((
                                    action.get('sequenceNumber'),
                                    action.get('type'),
                                    (action.get('drafter') or {}).get('id'),
                                    (action.get('draftable') or {}).get('name'),
                                ))
            buffer = buffer.split(b'\n')[-1]
    return games


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=0, help='only the first N series')
    args = parser.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    series_csv = os.path.join(OUT_DIR, 'series.csv')
    fetch(BASE + 'lol/series.csv', series_csv)
    rows = list(csv.DictReader(open(series_csv, encoding='utf-8')))
    if args.limit:
        rows = rows[: args.limit]

    # champion name -> Data Dragon id, using the cached champion list in data/
    ddragon = json.load(open(os.path.join(ROOT, 'data', 'ddragon-champions.json'), encoding='utf-8'))['data']
    normalise = lambda text: re.sub(r'[^a-z0-9]', '', text.lower())
    by_name = {}
    for champ in ddragon.values():
        by_name[normalise(champ['name'])] = champ['id']
        by_name[normalise(champ['id'])] = champ['id']
    by_name.update({'nunuandwillump': 'Nunu', 'wukong': 'MonkeyKing', 'drmundo': 'DrMundo'})

    games = []
    for index, row in enumerate(rows, 1):
        filename = os.path.join(OUT_DIR, 'raw', os.path.basename(row['file']))
        os.makedirs(os.path.dirname(filename), exist_ok=True)
        try:
            fetch(BASE + row['file'], filename)
            parsed = parse_series(filename)
        except Exception as error:  # noqa: BLE001 - a single bad file must not stop the run
            print(f'skip {row["series_id"]}: {error}', file=sys.stderr)
            continue
        for game in parsed.values():
            draft = sorted(
                [action for action in game['draft'] if action[2] and action[3]],
                key=lambda action: (action[0] or 99, action[1] or ''),
            )
            picks = [action for action in draft if action[1] == 'pick']
            if len(picks) != 10 or not game['winner']:
                continue
            blue_team = picks[0][2]
            if len({action[2] for action in picks}) != 2:
                continue
            blue = [by_name.get(normalise(action[3])) for action in picks if action[2] == blue_team]
            red = [by_name.get(normalise(action[3])) for action in picks if action[2] != blue_team]
            if None in blue or None in red or len(blue) != 5 or len(red) != 5:
                continue
            games.append({
                'season': (row['scheduled_start'] or '')[:4],
                'event': row['event'],
                'blue': blue,
                'red': red,
                'blueWon': game['winner'] == blue_team,
            })
        if index % 100 == 0:
            print(f'{index}/{len(rows)} series parsed, {len(games)} games')

    out = os.path.join(OUT_DIR, 'train-games.json')
    with open(out, 'w', encoding='utf-8') as handle:
        json.dump(games, handle)
    print(f'wrote {len(games)} games to {os.path.relpath(out, ROOT)}')


if __name__ == '__main__':
    main()
