import os

from corsheaders.defaults import default_headers

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "meticuly-local-development")
DEBUG = os.getenv("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,backend").split(",")
ROOT_URLCONF = "config.urls"
INSTALLED_APPS = [
    "django.contrib.auth", "django.contrib.contenttypes", "django.contrib.staticfiles", "corsheaders",
    "rest_framework", "drf_spectacular", "drf_spectacular_sidecar", "src.apps.MesConfig",
]
TEMPLATES = [{"BACKEND": "django.template.backends.django.DjangoTemplates", "APP_DIRS": True}]
STATIC_URL = "/static/"
MIDDLEWARE = ["corsheaders.middleware.CorsMiddleware", "django.middleware.common.CommonMiddleware"]
DATABASES = {"default": {
    "ENGINE": "django.db.backends.postgresql",
    "NAME": os.getenv("POSTGRES_DB", "meticuly"),
    "USER": os.getenv("POSTGRES_USER", "meticuly"),
    "PASSWORD": os.getenv("POSTGRES_PASSWORD", "meticuly"),
    "HOST": os.getenv("POSTGRES_HOST", "127.0.0.1"),
    "PORT": os.getenv("POSTGRES_PORT", "5432"),
}}
REST_FRAMEWORK = {
    "UNAUTHENTICATED_USER": None,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "src.adapters.http.errors.exception_handler",
}
SPECTACULAR_SETTINGS = {
    "TITLE": "Meticuly MES API",
    "DESCRIPTION": "Manufacturing orders, production stages, physical stock, and lot traceability.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SWAGGER_UI_DIST": "SIDECAR",
    "SWAGGER_UI_FAVICON_HREF": "SIDECAR",
    "ENUM_NAME_OVERRIDES": {
        "OrderStatus": "src.models.Status.values",
        "ExecutionStatus": "src.models.ExecutionStatus.values",
        "MaterialCode": "src.models.ResourceCode.values",
    },
}
CORS_ALLOWED_ORIGINS = os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
CORS_ALLOW_HEADERS = (*default_headers, "x-operator-id")
DEMO_OPERATOR_CODE = os.getenv("DEMO_OPERATOR_CODE", "OP-AM-12")
DEMO_QA_PASSWORD = os.getenv("DEMO_QA_PASSWORD", "demo-qa-release" if DEBUG else "")
TIME_ZONE = "Asia/Bangkok"
USE_TZ = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
