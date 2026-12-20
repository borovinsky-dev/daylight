FROM python:3.14-slim

WORKDIR /entertainment-service

COPY ./requirements.txt /entertainment-service/requirements.txt

RUN pip install --no-cache-dir -r requirements.txt

COPY ./app /entertainment-service/app
COPY ./static /entertainment-service/static

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]