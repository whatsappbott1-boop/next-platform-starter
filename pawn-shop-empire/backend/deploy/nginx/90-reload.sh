#!/bin/sh
# The image runs this before nginx starts. Picks up renewed certificates twice a day.
(while :; do sleep 12h; nginx -s reload; done) &
