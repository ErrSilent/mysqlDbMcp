FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

# System packages: git/curl for tooling, MySQL 8.0 server + client, and
# Node.js 22 (from NodeSource) to build and run the MCP server.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        git \
        gnupg \
        mysql-server \
        mysql-client \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# The `ubuntu` user (uid 1000) ships with the ubuntu:24.04 base image and is the
# user Cloud Agents run commands as. The apt postinst pre-initializes the data
# dir (owned by mysql, using auth_socket). Clear it so `init-mysql.sh` can do a
# clean insecure initialization owned by `ubuntu`, and give ubuntu ownership of
# the runtime/log directories so it can run mysqld without root.
RUN rm -rf /var/lib/mysql \
    && mkdir -p /var/lib/mysql /var/run/mysqld /var/log/mysql \
    && chown -R ubuntu:ubuntu /var/lib/mysql /var/run/mysqld /var/log/mysql

USER ubuntu
