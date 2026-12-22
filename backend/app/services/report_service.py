from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Iterable

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def logs_to_csv(rows: Iterable[dict]) -> str:
    output = io.StringIO()
    fieldnames = [
        "id",
        "created_at",
        "method",
        "endpoint",
        "ip_address",
        "status_code",
        "response_time_ms",
        "api_key_prefix",
        "is_threat",
        "threat_type",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    for r in rows:
        writer.writerow({k: r.get(k, "") for k in fieldnames})
    return output.getvalue()


def analytics_to_csv(analytics_payload: dict) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["SENTINEL Analytics Summary Report", datetime.now(timezone.utc).isoformat()])
    writer.writerow([])
    writer.writerow(["Metric", "Value"])
    summary = analytics_payload.get("summary", {})
    for k, v in summary.items():
        writer.writerow([k, v])

    writer.writerow([])
    writer.writerow(["Endpoint", "Requests", "Blocked", "Avg Response Time (ms)"])
    for ep in analytics_payload.get("endpoint_performance", []):
        writer.writerow([ep["endpoint"], ep["requests"], ep["blocked"], ep["avg_response_time"]])

    writer.writerow([])
    writer.writerow(["API Key Prefix", "Key Name", "Requests", "Blocked", "Avg Latency (ms)"])
    for kp in analytics_payload.get("api_key_performance", []):
        writer.writerow([kp["key_prefix"], kp["name"], kp["requests"], kp["blocked"], kp["avg_response_time"]])

    return output.getvalue()


def analytics_to_pdf(analytics_payload: dict, generated_by: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, title="SENTINEL Security Analytics Report")
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph("SENTINEL — API Security &amp; Rate Limiting Report", styles["Title"]))
    elements.append(
        Paragraph(
            f"Generated at {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} by {generated_by}",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 14))

    summary = analytics_payload.get("summary", {})
    summary_rows = [["Metric", "Value"]] + [[str(k).replace("_", " ").title(), str(v)] for k, v in summary.items()]
    t_sum = Table(summary_rows, colWidths=[260, 220])
    t_sum.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111620")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
            ]
        )
    )
    elements.append(Paragraph("Executive Security Summary", styles["Heading2"]))
    elements.append(t_sum)
    elements.append(Spacer(1, 14))

    ep_rows = [["Endpoint", "Requests", "Blocked", "Avg ms"]] + [
        [e["endpoint"][:42], str(e["requests"]), str(e["blocked"]), str(e["avg_response_time"])]
        for e in analytics_payload.get("endpoint_performance", [])[:15]
    ]
    t_ep = Table(ep_rows, colWidths=[240, 80, 80, 80])
    t_ep.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#DC143C")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ]
        )
    )
    elements.append(Paragraph("Endpoint Security Performance", styles["Heading2"]))
    elements.append(t_ep)

    doc.build(elements)
    return buf.getvalue()
