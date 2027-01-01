#!/bin/bash
# repair.sh when the planted bug never lands. A stand-in claude that only answers --version and never repairs.
cp -r "$1" /tmp/fo && cd /tmp/fo && rm -rf work && ln -s "$1/work" work
mkdir -p /tmp/fb && printf '#!/bin/sh\n[ "$1" = --version ] && echo "2.1.358 (stand-in)" && exit\necho CALLED >> /tmp/fb/called\n' > /tmp/fb/claude && chmod +x /tmp/fb/claude
sed -i 's/bill \* tip + 50/bill * tip + 51/' bugs/rounding.json
PATH=/tmp/fb:$PATH ./repair.sh rounding; echo "repair.sh exit $?"; ls /tmp/fb
