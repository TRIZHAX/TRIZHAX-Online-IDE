FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV DISPLAY=:99

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    python3 \
    python3-pip \
    python3-tk \
    python3-pyqt6 \
    gcc \
    g++ \
    make \
    openjdk-17-jdk-headless \
    openjdk-17-jre \
    php-cli \
    ruby \
    golang-go \
    nodejs \
    xvfb \
    fluxbox \
    x11vnc \
    novnc \
    websockify \
    procps \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -s /bin/bash -u 10001 runner \
    && mkdir -p /workspace /tmp/runtime \
    && chown -R runner:runner /workspace /tmp/runtime

COPY sandbox-entrypoint.sh /usr/local/bin/sandbox-entrypoint.sh
RUN chmod +x /usr/local/bin/sandbox-entrypoint.sh

USER runner
WORKDIR /workspace

CMD ["/usr/local/bin/sandbox-entrypoint.sh"]
