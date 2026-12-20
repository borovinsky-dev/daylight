FROM python:3.14-slim

WORKDIR /news-service

COPY ./requirements.txt /news-service/requirements.txt

RUN pip install --no-cache-dir -r requirements.txt

COPY ./app /news-service/app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
