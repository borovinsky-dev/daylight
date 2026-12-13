FROM python:3.14-slim

WORKDIR /api-gateway

COPY ./requirements.txt /api-gateway/requirements.txt

RUN pip install --no-cache-dir -r requirements.txt

COPY ./app /api-gateway/app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]