FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
COPY migrations migrations
USER nobody
CMD ["sh", "-c", "python -m flask --app app db upgrade && exec gunicorn --no-control-socket --bind 0.0.0.0:8000 'app:create_app()'"]
