class Conflict(Exception):
    def __init__(self, message: str, *, code: str):
        super().__init__(message)
        self.code = code


class InvalidFields(Exception):
    def __init__(self, fields: dict[str, str]):
        super().__init__("Check the submitted fields.")
        self.fields = fields


class NotFound(Exception):
    pass
