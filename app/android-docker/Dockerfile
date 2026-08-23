FROM eclipse-temurin:21-jdk-jammy

ENV ANDROID_SDK_ROOT=/opt/android-sdk
ENV ANDROID_HOME=$ANDROID_SDK_ROOT
ENV PATH=$PATH:$ANDROID_SDK_ROOT/cmdline-tools/latest/bin:$ANDROID_SDK_ROOT/platform-tools:/root/.bun/bin

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl unzip git unrar-free \
    && rm -rf /var/lib/apt/lists/*

# Android SDK command-line tools
RUN mkdir -p $ANDROID_SDK_ROOT/cmdline-tools && \
    curl -fsSL -o /tmp/cmdline-tools.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip && \
    unzip -q /tmp/cmdline-tools.zip -d $ANDROID_SDK_ROOT/cmdline-tools && \
    mv $ANDROID_SDK_ROOT/cmdline-tools/cmdline-tools $ANDROID_SDK_ROOT/cmdline-tools/latest && \
    rm /tmp/cmdline-tools.zip

# SDK components matching this project's variables.gradle (compileSdk/targetSdk 36).
# JDK 21 (not 17) because @capacitor/geolocation's Gradle module requires that toolchain.
RUN yes | sdkmanager --licenses > /dev/null 2>&1; \
    sdkmanager --update > /dev/null; \
    sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"

# Bun, to build the web assets before syncing them into the Android project
RUN curl -fsSL https://bun.sh/install | bash

WORKDIR /workspace
