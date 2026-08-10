"""
infer_column_types.py
Reads a real data sample (CSV or Excel) and produces column_type_hints.json
-- a name -> Power BI/TMSL data type mapping. This fixes a real bug:
build_semantic_model.py was defaulting EVERY column to "string", including
Revenue/Cost/Quantity/Profit -- which would break the moment anyone tried
to SUM() them in Power BI, since you cannot aggregate a string column.

Run:
    python infer_column_types.py path/to/your/data.xlsx
    python infer_column_types.py path/to/your/data.csv

Then build_semantic_model.py automatically picks up column_type_hints.json
if it exists in the project folder and uses it instead of guessing.
"""
import sys
import json
import pandas as pd

# pandas dtype -> TMSL/Power BI data type
DTYPE_MAP = {
    "int64": "int64",
    "int32": "int64",
    "float64": "double",
    "float32": "double",
    "bool": "boolean",
    "datetime64[ns]": "dateTime",
    "datetime64[us]": "dateTime",
    "object": "string",
    "str": "string",
    "category": "string",
}


def infer_types(file_path: str) -> dict:
    if file_path.lower().endswith((".xlsx", ".xls")):
        df = pd.read_excel(file_path)
    else:
        df = pd.read_csv(file_path)
        # CSV has no native date type -- pandas reads date-looking text as
        # plain strings unless told otherwise, unlike Excel which preserves
        # real date cells. Try to detect date columns after the fact:
        # attempt a datetime conversion on every object/string column, and
        # keep it only if the conversion actually succeeded for (almost)
        # every value -- not just a few coincidentally date-shaped strings.
        for col in df.select_dtypes(include=["object"]).columns:
            converted = pd.to_datetime(df[col], errors="coerce", format="mixed")
            success_rate = converted.notna().mean()
            if success_rate > 0.95:  # allow a few genuine nulls/blanks
                df[col] = converted

    hints = {}
    for col in df.columns:
        dtype_str = str(df[col].dtype)
        hints[col] = DTYPE_MAP.get(dtype_str, "string")  # unknown dtypes default safely to string
    return hints


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python infer_column_types.py path/to/data.xlsx")
        sys.exit(1)

    file_path = sys.argv[1]
    hints = infer_types(file_path)

    with open("column_type_hints.json", "w") as f:
        json.dump(hints, f, indent=2)

    print(f"Wrote column_type_hints.json from {file_path}:")
    for col, dtype in hints.items():
        print(f"  {col}: {dtype}")