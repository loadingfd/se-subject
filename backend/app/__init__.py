import os

from flask import Flask
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError

db = SQLAlchemy()


def database_url(testing):
    if not testing:
        return os.environ["DATABASE_URL"]
    message = "TEST_DATABASE_URL must point to a separate PostgreSQL taskflow_test database"
    try:
        url = make_url(os.getenv("TEST_DATABASE_URL", ""))
        development = os.getenv("DATABASE_URL")
    except (ArgumentError, ValueError) as exc:
        raise RuntimeError(message) from exc
    if (
        url.drivername != "postgresql+psycopg"
        or url.database != "taskflow_test"
        or url.query
        or (development and make_url(development).database == url.database)
    ):
        raise RuntimeError(message)
    return url


def create_app():
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 21 * 1024 * 1024  # Include multipart headers.
    app.config["TESTING"] = os.getenv("APP_ENV") == "testing"
    app.config["SQLALCHEMY_DATABASE_URI"] = database_url(app.testing)
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
        "pool_pre_ping": True,
        "connect_args": {"connect_timeout": 2},
    }
    db.init_app(app)
    Migrate(app, db)
    from .routes import api

    app.register_blueprint(api)
    return app
