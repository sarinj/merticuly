import pytest
from django.core.management import call_command


@pytest.fixture
def seeded(transactional_db):
    call_command("seed_demo_data", verbosity=0)
