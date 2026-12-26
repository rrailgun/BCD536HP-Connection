"""Compatibility entry point for the FastAPI server."""
import argparse

import uvicorn

from app.config import Settings
from app.main import create_app


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scanner", required=True)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    uvicorn.run(create_app(Settings(host=args.scanner)), host=args.host, port=args.port)


if __name__ == "__main__":
    main()
