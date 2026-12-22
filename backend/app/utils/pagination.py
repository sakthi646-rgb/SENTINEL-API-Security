from __future__ import annotations

from math import ceil
from typing import Any, Dict


def paginate_result(items: list[Any], total: int, page: int, page_size: int) -> Dict[str, Any]:
    pages = max(1, ceil(total / page_size)) if page_size > 0 else 1
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": pages,
    }
