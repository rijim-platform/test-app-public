# The test app's image (phase 2, step 4). Built only by BuildKit on the app server, from this
# folder of the repository: never customer code (handover, open issue 14).
#
# The founder's conditions (8 December 2026), checked offline by make k3s-files (check 17):
# - every npm command runs with --ignore-scripts, so no package's install script ever runs
#   under BuildKit, which runs as root;
# - the lockfile takes only versions at least 14 days old (--before, decision 0004);
# - every image is the one pinned Node image, by digest (decision 0004);
# - no "# syntax=" line: BuildKit uses its built-in Dockerfile reader and pulls no frontend image;
# - only the two npm steps get a network; every other RUN step has --network=none;
# - the app runs as user 1000, by number, so Pod Security "restricted" can check it is not root.
#
# Targets: "lockfile" writes package-lock.json out (change 1b: buildctl ... --opt
# target=lockfile --output type=local); "app" (the default, the last stage) is the image.

FROM docker.io/library/node:24.22.3-alpine3.24@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS lock
WORKDIR /app
COPY package.json ./
# --before: only versions published at least 14 days before the lockfile was made (decision 0004,
# the waiting period). Moved forward only with the founder's approval of a new lockfile.
RUN npm install --package-lock-only --ignore-scripts --no-audit --no-fund --before=2026-11-24T00:00:00Z

FROM scratch AS lockfile
COPY --from=lock /app/package-lock.json /

FROM docker.io/library/node:24.22.3-alpine3.24@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM docker.io/library/node:24.22.3-alpine3.24@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS app
# The running app needs node only: npm, corepack and yarn leave the image (146 npm packages
# in the base image's own software list, none of them used at run time).
RUN --network=none rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
    /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json server.js index.html ./
ENV NODE_ENV=production
USER 1000
EXPOSE 8080
CMD ["node", "server.js"]
