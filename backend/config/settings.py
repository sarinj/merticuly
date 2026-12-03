import os

from corsheaders.defaults import default_headers

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "meticuly-local-development")
DEBUG = os.getenv("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,backend").split(",")
ROOT_URLCONF = "config.urls"
INSTALLED_APPS = ["django.contrib.contenttypes", "corsheaders", "rest_framework", "manufacturing"]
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
    "EXCEPTION_HANDLER": "config.errors.exception_handler",
}
CORS_ALLOWED_ORIGINS = os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
CORS_ALLOW_HEADERS = (*default_headers, "x-operator-id")
DEMO_OPERATOR_CODE = os.getenv("DEMO_OPERATOR_CODE", "OP-AM-12")
TIME_ZONE = "Asia/Bangkok"
USE_TZ = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
