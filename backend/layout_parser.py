"""
layout_parser.py

Cognos Report Studio Layout Parser (v1)

Supports:
- reportPages
- page
- pageBody
- table
- tableRow
- tableCell
- nested tables
- vizControl
- list
- block
- row/column indexing
- colSpan/rowSpan
"""

import xml.etree.ElementTree as ET


def _strip_ns(tag):
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _children(elem, name=None):
    items = []
    for c in list(elem):
        if name is None or _strip_ns(c.tag) == name:
            items.append(c)
    return items


def _find_child(elem, name):
    for c in list(elem):
        if _strip_ns(c.tag) == name:
            return c
    return None


def _find_visual_properties(viz):
    props = {}

    for node in viz.iter():
        tag = _strip_ns(node.tag)
        if tag.startswith("vizProperty"):
            key = node.attrib.get("name")
            if not key:
                continue

            value = (
                node.attrib.get("value")
                or node.attrib.get("val")
                or (node.text.strip() if node.text else "")
            )

            if not value:
                value_node = _find_child(node, "value")
                if value_node is not None and value_node.text:
                    value = value_node.text.strip()

            props[key] = value

    return props


def _parse_table(table):
    layout = {
        "type": "table",
        "rows": []
    }

    rows_parent = _find_child(table, "tableRows")
    if rows_parent is None:
        return layout

    row_number = 1

    for row in _children(rows_parent, "tableRow"):

        row_json = {
            "row_index": row_number,
            "cells": []
        }

        cells_parent = _find_child(row, "tableCells")

        if cells_parent is not None:

            col = 1

            for cell in _children(cells_parent, "tableCell"):

                cell_json = {
                    "column_index": col,
                    "colSpan": int(cell.attrib.get("colSpan", "1")),
                    "rowSpan": int(cell.attrib.get("rowSpan", "1")),
                    "tableHeader": cell.attrib.get("tableHeader") == "true",
                    "contents": []
                }

                for child in list(cell):

                    tag = _strip_ns(child.tag)

                    # Same wrapping pattern as pageBody: tableCell's real
                    # payload (vizControl/list/block/table) sits one level
                    # deeper inside a <contents> element in real exports.
                    if tag == "contents":
                        cell_payload_source = list(child)
                    else:
                        cell_payload_source = [child] if tag in ("vizControl", "list", "block", "table") else []

                    for payload_child in cell_payload_source:
                        ptag = _strip_ns(payload_child.tag)

                        if ptag == "vizControl":

                            props = _find_visual_properties(payload_child)

                            cell_json["contents"].append({
                                "type": "visual",
                                "name": payload_child.attrib.get("name"),
                                "visual_type": payload_child.attrib.get("type"),
                                "width": props.get("vcWidth"),
                                "height": props.get("vcHeight"),
                                "properties": props
                            })

                        elif ptag == "list":

                            cell_json["contents"].append({
                                "type": "list",
                                "name": payload_child.attrib.get("name"),
                                "query": payload_child.attrib.get("refQuery")
                            })

                        elif ptag == "block":

                            cell_json["contents"].append({
                                "type": "block"
                            })

                        elif ptag == "table":

                            cell_json["contents"].append(
                                _parse_table(payload_child)
                            )

                row_json["cells"].append(cell_json)

                col += cell_json["colSpan"]

        layout["rows"].append(row_json)
        row_number += 1

    return layout


def parse_layout(xml_path):

    tree = ET.parse(xml_path)
    root = tree.getroot()

    result = {
        "pages": []
    }

    report_pages = None

    for node in root.iter():
        if _strip_ns(node.tag) == "reportPages":
            report_pages = node
            break

    if report_pages is None:
        return result

    for page in _children(report_pages, "page"):

        page_json = {
            "page_name": page.attrib.get("name", "UnnamedPage"),
            "containers": []
        }

        body = _find_child(page, "pageBody")

        if body is None:
            result["pages"].append(page_json)
            continue

        # Real Cognos exports wrap the actual layout content one level
        # deeper than expected: pageBody -> contents -> table/block,
        # not pageBody -> table/block directly. Descend into <contents>
        # if present, otherwise fall back to pageBody's direct children
        # (covers export variants that don't use the wrapper).
        contents_el = _find_child(body, "contents")
        container_source = contents_el if contents_el is not None else body

        for child in list(container_source):

            tag = _strip_ns(child.tag)

            if tag == "table":
                page_json["containers"].append(_parse_table(child))

            elif tag == "block":
                page_json["containers"].append({
                    "type": "block"
                })

        result["pages"].append(page_json)

    return result


if __name__ == "__main__":
    import json
    import sys

    path = sys.argv[1]

    print(json.dumps(parse_layout(path), indent=2))