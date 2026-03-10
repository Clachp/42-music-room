#!/bin/sh

set -e

npm run db:deploy

npm run start:dev    # tsx watch