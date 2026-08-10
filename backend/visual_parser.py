"""
visual_parser.py

Phase 2

Extracts report visuals from a Cognos Report XML.

Supports:

- Clustered Column
- Bar
- Pie
- Line
- Table (List)
- Text Items

Returns a Power BI friendly visual model.
"""

import xml.etree.ElementTree as ET


def _strip_ns(tag):
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _iter_local(elem, tag_name):
    for child in elem.iter():
        if _strip_ns(child.tag) == tag_name:
            yield child


def _direct_children(elem, tag):
    return [c for c in elem if _strip_ns(c.tag) == tag]


def _previous_text_title(parent, current):
    """
    Finds the nearest textItem before a visual.
    """

    children = list(parent)

    try:
        idx = children.index(current)
    except ValueError:
        return None

    for i in range(idx - 1, -1, -1):

        node = children[i]

        if _strip_ns(node.tag) != "textItem":
            continue

        static = next(_iter_local(node, "staticValue"), None)

        if static is not None and static.text:
            return static.text.strip()

    return None


# def build_datastore_query_map(root):
#     """
#     Maps Cognos datastore aliases to actual query names.

#     Example

#     Data store  -> Query1
#     Data store1 -> Query2
#     Data store2 -> Query3
#     """

#     mapping = {}

#     #
#     # Common Cognos structure
#     #

#     for ds in _iter_local(root, "XMLDataSource"):

#         ds_name = ds.attrib.get("name")
#         query = ds.attrib.get("refQuery")

#         if ds_name and query:
#             mapping[ds_name] = query

#     #
#     # Alternate Cognos structure
#     #

#     for ds in _iter_local(root, "dataStore"):

#         ds_name = ds.attrib.get("name")
#         query = ds.attrib.get("refQuery")

#         if ds_name and query:
#             mapping[ds_name] = query

#     return mapping

def build_datastore_query_map(root):
    """
    Maps Cognos reportDataStore names to query names.

    Example:
        Data store  -> Query1
        Data store1 -> Query2
        Data store2 -> Query3
    """

    mapping = {}

    for report_store in _iter_local(root, "reportDataStore"):

        datastore_name = report_store.attrib.get("name")

        if not datastore_name:
            continue

        query_node = next(_iter_local(report_store, "dsV5ListQuery"), None)

        if query_node is None:
            continue

        query_name = query_node.attrib.get("refQuery")

        if query_name:
            mapping[datastore_name] = query_name

    print("\n===== DATASTORE MAP =====")
    print(mapping)
    print("=========================\n")

    return mapping

def extract_chart_title(parent, viz):
    """
    Tries multiple ways to determine the chart title.
    """

    #
    # 1. Title inside chart
    #

    for static in _iter_local(viz, "staticValue"):

        if static.text and static.text.strip():
            return static.text.strip()

    #
    # 2. Previous text item
    #

    if parent is not None:

        title = _previous_text_title(parent, viz)

        if title:
            return title

    #
    # 3. Chart name
    #

    name = viz.attrib.get("name")

    if name:
        return name

    return None


def parse_visuals(xml_path):

    tree = ET.parse(xml_path)

    root = tree.getroot()

    datastore_map = build_datastore_query_map(root)
    print("\n===== DATASTORE MAP =====")
    print(datastore_map)
    print("=========================\n")

    visuals = []

    visual_id = 1

    #
    # Parse Charts
    #

    for viz in _iter_local(root, "vizControl"):

        parent = None

        for p in root.iter():
            if viz in list(p):
                parent = p
                break

        title = extract_chart_title(parent, viz)

        chart_type = viz.attrib.get("type", "").split(".")[-1]

        chart_name = viz.attrib.get("name", chart_type)

        query_name = None

        dataset_node = next(_iter_local(viz, "vcDataSet"), None)

        if dataset_node is not None:

            datastore = dataset_node.attrib.get("refDataStore")

            query_name = datastore_map.get(datastore, datastore)

        fields = {
            "category": [],
            "series": [],
            "values": []
        }

        for slot in _iter_local(viz, "vcSlotData"):

            slot_name = slot.attrib.get("idSlot")

            cols = []

            for col in _iter_local(slot, "vcSlotDsColumn"):

                ref = col.attrib.get("refDsColumn")

                if ref:
                    cols.append(ref)

            if slot_name == "categories":
                fields["category"] = cols

            elif slot_name == "series":
                fields["series"] = cols

            elif slot_name == "values":
                fields["values"] = cols

        properties = {}

        for prop in _iter_local(viz, "vizPropertyLengthValue"):

            properties[prop.attrib.get("name")] = prop.text

        for prop in _iter_local(viz, "vizPropertyEnumValue"):

            properties[prop.attrib.get("name")] = prop.text

        visuals.append({

            "id": f"visual_{visual_id}",

            "visual_type": "chart",

            "chart_type": chart_type,

            "name": chart_name,

            "title": title,

            "query": query_name,

            "fields": fields,

            "properties": properties

        })

        visual_id += 1

    #
    # Parse Lists
    #

    for lst in _iter_local(root, "list"):

        columns = []

        for item in _iter_local(lst, "dataItemLabel"):

            ref = item.attrib.get("refDataItem")

            if ref:
                columns.append(ref)

        visuals.append({

            "id": f"visual_{visual_id}",

            "visual_type": "table",

            "query": lst.attrib.get("refQuery"),

            "columns": columns

        })

        visual_id += 1

    return visuals


if __name__ == "__main__":

    import json
    import sys

    path = sys.argv[1]

    print(json.dumps(parse_visuals(path), indent=2))