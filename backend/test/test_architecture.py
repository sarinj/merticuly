import ast
from importlib.util import resolve_name
from pathlib import Path
from sys import stdlib_module_names


ROOT = Path(__file__).resolve().parents[1] / "src"


def imported_modules(path: Path):
    package = ".".join((ROOT.name, *path.relative_to(ROOT).parent.parts))
    for node in ast.walk(ast.parse(path.read_text(), filename=str(path))):
        if isinstance(node, ast.Import):
            yield from (alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                yield resolve_name("." * node.level + node.module, package)
            else:
                parent = resolve_name("." * node.level, package)
                yield from (f"{parent}.{alias.name}" for alias in node.names)


def test_domain_and_application_import_dependencies_only_inward():
    for layer, allowed_modules in (
        ("domain", (f"{ROOT.name}.domain",)),
        ("application", (f"{ROOT.name}.application", f"{ROOT.name}.domain")),
    ):
        paths = list((ROOT / layer).rglob("*.py"))
        assert paths, f"No source files found for {layer}"
        for path in paths:
            for module in imported_modules(path):
                allowed = module.split(".")[0] in stdlib_module_names or any(
                    module == prefix or module.startswith(f"{prefix}.") for prefix in allowed_modules
                )
                assert allowed, f"{path.relative_to(ROOT)} imports outer dependency {module}"
