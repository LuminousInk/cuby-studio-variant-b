# CC0 fetch tool: test output

Regenerated from fresh runs on this machine (Windows 11, Node v24.22.2, tar: System32 bsdtar).

## 1. node tools/aspen-master/assets/fetch-cc0.test.mjs
```
host checks
PASS https://dl.polyhaven.org/a
PASS https://ambientcg.com/get?file=a
PASS http://ambientcg.com/a
PASS https://evil.example/a
PASS https://ambientcg.com.evil.example/a
entry checks
PASS a/b.jpg
PASS ../x.jpg
PASS /etc/x.jpg
PASS C:\x.jpg
PASS a/../../x.jpg
PASS a\..\x.jpg
PASS run.exe
PASS link entry refused
tar listing parser
PASS file, time format
PASS file, year format, space in name
PASS file, four-digit size
PASS symlink flagged
PASS directory flagged
PASS unparseable line returns null
sha256
PASS sha256('abc')
zip round trip
PASS zip signature PK\x03\x04
PASS archive entry count
PASS archive entry name
PASS archive entry check
PASS extracted bytes

25 passed, 0 failed
EXIT=0
```

## 2. --dry-run (empty manifest)
```
EXIT=0
```

## 3. real run (empty manifest, must download nothing)
```
EXIT=0
```

Result: all three ran. 25/25 test checks passed. No download was performed, so no download is claimed.
