FROM python:3.14-slim

WORKDIR /identity-service

COPY ./requirements.txt /identity-service/requirements.txt

RUN pip install --no-cache-dir -r requirements.txt

COPY ./app /identity-service/app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
