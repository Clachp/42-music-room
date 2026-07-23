FROM httpd:2.4-alpine
RUN apk add --no-cache curl bc
COPY rampup-inner.sh /usr/local/bin/rampup.sh
RUN chmod +x /usr/local/bin/rampup.sh
ENTRYPOINT ["sleep", "infinity"]
