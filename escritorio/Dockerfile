# syntax=docker/dockerfile:1
# Compila Velas para Linux (deb, rpm y AppImage). Ubuntu 22.04 a propósito: el ejecutable corre en
# cualquier distribución con un glibc igual o más nuevo que el de donde se compiló.
FROM ubuntu:22.04 AS base
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential ca-certificates curl wget file pkg-config xdg-utils \
      libwebkit2gtk-4.1-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev \
    && rm -rf /var/lib/apt/lists/*
ENV RUSTUP_HOME=/opt/rustup CARGO_HOME=/opt/cargo PATH=/opt/cargo/bin:$PATH
# Versiones fijas: el mismo código da el mismo instalador. Subirlas es un cambio a propósito.
ARG RUST=1.100.1
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain "${RUST}"
ARG TAURI_CLI=2.13.0
ARG TAURI_CLI_SHA256=b1c20ce3911604d27a61b7c7db67bf621e316c6e9d75f52c4b77d78c7069d42a
RUN curl -fsSL "https://github.com/tauri-apps/tauri/releases/download/tauri-cli-v${TAURI_CLI}/cargo-tauri-x86_64-unknown-linux-gnu.tgz" -o /tmp/cargo-tauri.tgz \
    && echo "${TAURI_CLI_SHA256}  /tmp/cargo-tauri.tgz" | sha256sum -c - \
    && tar xzf /tmp/cargo-tauri.tgz -C /opt/cargo/bin && rm /tmp/cargo-tauri.tgz

FROM base AS build
WORKDIR /src
COPY . .
# Dentro de Docker no hay FUSE: las herramientas de AppImage se extraen en vez de montarse.
ENV APPIMAGE_EXTRACT_AND_RUN=1
# Vacío = la dirección de producción que trae src/main.rs.
ARG VELAS_SITIO=
# target/ es una caché que sobrevive entre compilaciones: se borran los paquetes viejos para que
# de aquí solo salgan los de esta versión.
RUN --mount=type=cache,id=velas-cargo-registry,target=/opt/cargo/registry \
    --mount=type=cache,id=velas-target,target=/src/target \
    rm -rf target/release/bundle \
    && VELAS_SITIO="${VELAS_SITIO}" cargo tauri build \
    && mkdir /out \
    && cp target/release/bundle/deb/*.deb target/release/bundle/rpm/*.rpm target/release/bundle/appimage/*.AppImage Cargo.lock /out/

# Las pruebas de la cáscara: qué direcciones se quedan dentro de la ventana y cuáles se abren
# fuera. construir.sh las corre antes de compilar (docker build --target pruebas .).
FROM base AS pruebas
WORKDIR /src
COPY . .
RUN --mount=type=cache,id=velas-cargo-registry,target=/opt/cargo/registry \
    --mount=type=cache,id=velas-target,target=/src/target \
    cargo test --locked

FROM scratch AS out
COPY --from=build /out/ /
