"""Run a Python file inside the open Blender through the MCP add-on socket.

Usage: python3 blender/send.py blender/build_lembah.py [NAME=VALUE ...]
"""

import json
import pathlib
import socket
import sys


def main():
    script = pathlib.Path(sys.argv[1]).resolve()
    defines = "".join(f"{name} = {value!r}\n" for name, value in (a.split("=", 1) for a in sys.argv[2:]))
    code = f"__file__ = {str(script)!r}\n" + defines + script.read_text()
    request = json.dumps({"type": "execute", "code": code, "strict_json": True}).encode() + b"\0"

    with socket.create_connection(("localhost", 9876), timeout=3600) as conn:
        conn.sendall(request)
        reply = bytearray()
        while b"\0" not in reply:
            chunk = conn.recv(65536)
            if not chunk:
                break
            reply += chunk

    response = json.loads(bytes(reply).split(b"\0")[0])
    print(json.dumps(response, indent=2)[-4000:])
    sys.exit(0 if response.get("status") == "ok" else 1)


if __name__ == "__main__":
    main()
