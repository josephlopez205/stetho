"""Turn uploaded image bytes into the uint8 (28, 28) arrays the models were trained on."""

import base64
import io

import numpy as np
from PIL import Image, UnidentifiedImageError

SIZE = 28
ALLOWED_FORMATS = {"PNG", "JPEG"}
MAX_BYTES = 2 * 1024 * 1024
MAX_SIDE = 4096


class BadImage(ValueError):
    """The upload is not a usable PNG or JPEG image."""


def decode_image(data: bytes) -> np.ndarray:
    """PNG or JPEG bytes -> grayscale uint8 (28, 28).

    Larger images are resized with Lanczos filtering. MedMNIST crops are centred on the organ,
    so uploads should be crops of the same kind for the predictions to mean anything.
    """
    if not data:
        raise BadImage("The file is empty.")
    if len(data) > MAX_BYTES:
        raise BadImage(f"The file is larger than {MAX_BYTES // (1024 * 1024)} MB.")
    try:
        with Image.open(io.BytesIO(data)) as img:
            if img.format not in ALLOWED_FORMATS:
                raise BadImage(f"Only PNG and JPEG are accepted, not {img.format}.")
            if max(img.size) > MAX_SIDE:
                raise BadImage(f"The image is larger than {MAX_SIDE} pixels on a side.")
            gray = img.convert("L")
            if gray.size != (SIZE, SIZE):
                gray = gray.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
            return np.asarray(gray, dtype=np.uint8).copy()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise BadImage("The file could not be read as an image.") from exc


def to_input(images: np.ndarray) -> np.ndarray:
    """uint8 (n, 28, 28) -> float32 (n, 1, 28, 28) between 0 and 1, as images_to_tensor does."""
    return (np.asarray(images, dtype=np.float32) / 255.0)[:, None, :, :]


def png_data_url(image: np.ndarray) -> str:
    """uint8 (28, 28) -> a data: URL holding a PNG."""
    buffer = io.BytesIO()
    Image.fromarray(np.asarray(image, dtype=np.uint8)).save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
