#!/bin/sh
# Container start: bring the database schema up to date, then run the API.
# `exec` replaces this shell with node, so `docker stop` (SIGTERM) reaches Nest's shutdown hooks
# directly and the worker can finish saving the PO it is processing.
set -e
npx --no-install prisma migrate deploy
exec node dist/src/main.js
