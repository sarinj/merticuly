from django.db import migrations


def link_operator_history(apps, schema_editor):
    alias = schema_editor.connection.alias
    users = apps.get_model("manufacturing", "User").objects.using(alias)
    for code, name, role in [
        ("OP-AM-12", "Somchai Charoen", "Lead AM Engineer"),
        ("OP-AM-08", "Anucha Prasert", "AM Engineer"),
    ]:
        users.get_or_create(operator_code=code, defaults={"name": name, "role": role})

    fields = {
        "OrderAuditEvent": [("operator_code_snapshot", "operator")],
        "MaterialConsumptionLog": [("operator_code_snapshot", "operator")],
        "ResourceReplenishmentLog": [("operator_code_snapshot", "operator")],
        "OrderStepExecution": [(f"{state}_by_operator", f"{state}_by") for state in ("started", "completed", "held")],
    }
    for model, links in fields.items():
        rows = apps.get_model("manufacturing", model).objects.using(alias)
        for snapshot, relation in links:
            for code in rows.exclude(**{snapshot: ""}).order_by().values_list(snapshot, flat=True).distinct():
                user, _ = users.get_or_create(
                    operator_code=code, defaults={"name": code, "is_active": False},
                )
                rows.filter(**{snapshot: code}).update(**{f"{relation}_id": user.pk})


class Migration(migrations.Migration):
    dependencies = [("manufacturing", "0007_operators_and_stock_adjustments")]
    operations = [migrations.RunPython(link_operator_history, migrations.RunPython.noop)]
