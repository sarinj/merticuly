import django.utils.timezone
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("manufacturing", "0001_initial")]

    operations = [
        migrations.RemoveConstraint(model_name="resourcepool", name="valid_pool_balance"),
        migrations.RenameModel(old_name="ResourcePool", new_name="Resource"),
        migrations.RenameField(model_name="resource", old_name="total_capacity", new_name="total_stock"),
        migrations.RenameField(model_name="resource", old_name="consumed_quantity", new_name="consumed_total"),
        migrations.RenameModel(old_name="StepResourceRequirement", new_name="StepMaterialRequirement"),
        migrations.RenameModel(old_name="ResourceConsumptionLog", new_name="MaterialConsumptionLog"),
        migrations.AlterField(model_name="resource", name="category", field=models.CharField(max_length=20)),
        migrations.AlterField(model_name="orderstepexecution", name="queued_at",
                              field=models.DateTimeField(default=django.utils.timezone.now)),
    ]
