# Vulnerable Node.js Lab (Docker)

## Overview
This intentionally vulnerable Node.js app provides:
- vulnerable product page with SQL injection
- reflected & stored XSS (search & comments)
- plaintext login (weak auth)
- insecure file upload (no validation)
- unprotected admin route

**Run only on a local machine or VM you control.**

## Requirements
- Docker and docker-compose installed.

## Run
1. Clone / copy files into a folder.
2. Run:
```shell
docker-compose up --build
```
3. Open: http://localhost:3000

## DB
The SQLite DB is created at `./data/data.db` (created on build). If you need to re-init:
```shell
docker-compose run --rm vuln-app npm run init-db
```

## Quick tests
- Products: http://localhost:3000/products
- Product SQLi test:
  - Visit a product URL: `http://localhost:3000/product?id=1`
  - Try SQL injection payloads in `id` (example payload to test error/info):
    - `http://localhost:3000/product?id=1 OR 1=1`
    - `http://localhost:3000/product?id=1; DROP TABLE products` (SQLite may not allow; but injection is possible)
- Stored XSS:
  - Go to a product page and post a comment with `<script>alert('XSS')</script>` — it will execute when viewing.
- Reflected XSS:
  - Visit: `http://localhost:3000/search?q=<script>alert('reflected')</script>`
- Login:
  - Use `admin` / `admin123` or `alice` / `alicepass`
- File upload:
  - Upload any file at `/upload` and access via `/uploads/<generated-filename>`
- Admin:
  - Visit `/admin-secret` (no auth)

## Notes for testing tools
- OWASP ZAP: set target to `http://host.docker.internal:3000` (or `http://localhost:3000` on Linux) and run baseline or active scan.
- nikto: `nikto -h http://localhost:3000`
- sqlmap: example:
```shell
sqlmap -u "http://localhost:3000/product?id=1
```
" --batch --level=3 --risk=2 --threads=2 --dbs

- nmap: `nmap -sV -p- localhost`

## Cleanup
Stop with CTRL+C then:
```shell
docker-compose down
```

## Notes
- This lab is intentionally insecure for learning/testing only.
- Do not expose this container or site to the public internet.
- Always get permission before testing real systems.


zap.sh -cmd -quickurl http://localhost:3000 -quickout ./zap_full_report.html -quickprogress


nikto -h http://localhost:3000

sqlmap -u "http://localhost:3000/product?id=1" --batch
sqlmap -u "http://localhost:3000/product?id=1" -D products --tables --batch

// msfconsole -q -x "workspace -a webtest; use auxiliary/scanner/http/http_version; set RHOSTS 127.0.0.1; set RPORT 3000; run; use auxiliary/scanner/http/robots_txt; set RHOSTS 127.0.0.1; set RPORT 3000; run; use auxiliary/scanner/http/dir_scanner; set RHOSTS 127.0.0.1; set RPORT 3000; set THREADS 20; run; use auxiliary/scanner/http/http_login; set RHOSTS 127.0.0.1; set RPORT 3000; set AUTH_URI /login; set USERPASS_FILE /home/marwan/userpass.txt set THREADS 5; set VERBOSE true; run; exit"
