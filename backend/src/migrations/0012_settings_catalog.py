from django.db import migrations, models


def snapshot_existing_orders(apps, schema_editor):
    Piece = apps.get_model("manufacturing", "ImplantPiece")
    Requirement = apps.get_model("manufacturing", "StepMaterialRequirement")
    Order = apps.get_model("manufacturing", "ManufacturingOrder")
    implants = Order._meta.get_field("implant_category").choices
    for code, name in implants:
        Piece.objects.create(code=code, name=name)
        rows = [
            {"step_sequence": row.step.sequence_number, "resource_code": row.resource.code,
             "baseline_quantity": str(row.baseline_quantity), "timing": "START"}
            for row in Requirement.objects.filter(implant_category=code)
            .select_related("step", "resource").order_by("step__sequence_number", "id")
        ]
        Order.objects.filter(implant_category=code).update(implant_name=name, recipe_snapshot=rows)


class Migration(migrations.Migration):
    dependencies = [("manufacturing", "0011_return_started_step_to_queue")]
    operations = [
        migrations.CreateModel(
            name="ImplantPiece",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("code", models.CharField(max_length=20, unique=True)),
                ("name", models.CharField(max_length=100)),
                ("is_active", models.BooleanField(default=True)),
                ("revision", models.PositiveIntegerField(default=1)),
            ],
            options={"ordering": ["id"]},
        ),
        migrations.AddField("manufacturingorder", "implant_name", models.CharField(max_length=100, default=""), preserve_default=False),
        migrations.AddField("manufacturingorder", "recipe_revision", models.PositiveIntegerField(default=1)),
        migrations.AddField("manufacturingorder", "recipe_snapshot", models.JSONField(default=list)),
        migrations.AddField("stepmaterialrequirement", "timing", models.CharField(
            max_length=8, choices=[("START", "On Step Start"), ("COMPLETE", "On Step Complete")], default="START")),
        migrations.RunPython(snapshot_existing_orders, migrations.RunPython.noop),
        migrations.AlterField("manufacturingorder", "implant_category", models.CharField(max_length=20)),
        migrations.RemoveConstraint("stepmaterialrequirement", "unique_recipe_resource"),
        migrations.RenameField("stepmaterialrequirement", "implant_category", "implant"),
        migrations.AlterField("stepmaterialrequirement", "implant", models.ForeignKey(
            to="manufacturing.implantpiece", to_field="code", db_column="implant_category",
            related_name="requirements", on_delete=models.CASCADE)),
        migrations.AddConstraint("stepmaterialrequirement", models.UniqueConstraint(
            fields=("implant", "step", "resource"), name="unique_recipe_resource")),
        migrations.RemoveConstraint("resource", "physical_resource_code_category_unit"),
        migrations.AlterField("resource", "code", models.CharField(max_length=20, unique=True)),
        migrations.AddConstraint("resource", models.CheckConstraint(
            condition=models.Q(category="RAW_BIOMATERIAL", unit="g")
            | models.Q(category__in=["STERILE_CONSUMABLE", "PACKAGING_KIT"], unit="units"),
            name="physical_resource_category_unit")),
        migrations.AlterField("orderauditevent", "resource_summary_badge", models.TextField(blank=True)),
        migrations.RemoveConstraint("workingstep", "positive_step_capacity"),
        migrations.AddConstraint("workingstep", models.CheckConstraint(
            condition=models.Q(max_concurrent_capacity__gte=0), name="nonnegative_step_capacity")),
    ]
