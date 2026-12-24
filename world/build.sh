#!/bin/sh
# Rebuilds ../world.js from src/. Needs Node: run `npm install` in this folder first.
cd "$(dirname "$0")" && npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=../world.js
