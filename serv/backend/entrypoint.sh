#!/bin/sh

set -e

npm run db:deploy

npm run start        # node dist/index.js