import json
import os

CONFIG = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "blob_config.json"
)


class BlobStorage:

    def __init__(self, config_path=CONFIG):

        self.config_path = config_path
        self.config = {}

        if os.path.exists(self.config_path):
            with open(self.config_path, "r", encoding="utf-8") as f:
                self.config = json.load(f)

    def table_exists(self, table_name):
        return table_name in self.config

    def get_table_config(self, table_name):
        return self.config.get(table_name)

    def get_blob_url(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("blobUrl")
        return None

    def get_container(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("container")
        return None

    def get_file_name(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("fileName")
        return None

    def get_storage(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("storage")
        return None

    def get_file_type(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("type")
        return None

    def get_delimiter(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("delimiter", ",")
        return ","

    def get_encoding(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("encoding", 65001)
        return 65001

    def has_headers(self, table_name):
        table = self.get_table_config(table_name)
        if table:
            return table.get("hasHeaders", True)
        return True

    def list_configured_tables(self):
        return list(self.config.keys())


if __name__ == "__main__":

    blob = BlobStorage()

    tables = blob.list_configured_tables()

    if not tables:
        print("No Blob tables configured.")
    else:
        print("Configured Blob Tables\n")

        for table in tables:
            print(f"Table      : {table}")
            print(f"Storage    : {blob.get_storage(table)}")
            print(f"Container  : {blob.get_container(table)}")
            print(f"File       : {blob.get_file_name(table)}")
            print(f"Type       : {blob.get_file_type(table)}")
            print(f"Delimiter  : {blob.get_delimiter(table)}")
            print(f"Encoding   : {blob.get_encoding(table)}")
            print(f"Headers    : {blob.has_headers(table)}")
            print(f"Blob URL   : {blob.get_blob_url(table)}")
            print("-" * 70)