import socket


def command_bytes(command: str) -> bytes:
    if not command or any(c in command for c in "\r\n\x00"):
        raise ValueError("Provide one command without line endings")
    return command.encode("ascii") + b"\r"


def udp_command(host, port, timeout, payload):
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as connection:
        connection.settimeout(timeout)
        connection.connect((host, port))
        connection.send(payload)
        return connection.recv(65535)


def serial_command(device, baud, timeout, payload):
    import serial

    with serial.Serial(device, baud, timeout=timeout,
                       write_timeout=timeout) as connection:
        connection.write(payload)
        reply = connection.read_until(b"\r", size=65535)
        if not reply.endswith(b"\r"):
            raise TimeoutError("Incomplete serial reply")
        return reply
