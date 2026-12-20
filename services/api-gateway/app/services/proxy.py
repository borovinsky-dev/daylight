import logging

import httpx

from fastapi import Request, Response

logger = logging.getLogger(__name__)

# Заголовки, которые не пересылаем в микросервис.
# x-user-id клиент подделать не должен: его выставляет только сам Gateway.
SKIP_REQUEST_HEADERS = {
    "host",
    "content-length",
    "connection",
    "x-user-id",
}

SKIP_RESPONSE_HEADERS = {
    "content-encoding",
    "content-length",
    "transfer-encoding",
    "connection",
}


async def proxy_request(
    request: Request,
    target_url: str,
    json_body: dict | None = None,
) -> Response:
    client: httpx.AsyncClient = request.app.state.http_client

    headers = {
        key: value
        for key, value in request.headers.items()
        if key.lower() not in SKIP_REQUEST_HEADERS
    }

    # user_id кладёт AuthenticationMiddleware после проверки access-токена
    user_id = getattr(request.state, "user_id", None)
    if user_id:
        headers["X-User-Id"] = str(user_id)

    # Тело: если роутер разобрал его в модель, передаём json_body,
    # иначе пересылаем сырое тело как есть.
    body_kwargs = (
        {"json": json_body} if json_body is not None else {"content": await request.body()}
    )

    try:
        upstream = await client.request(
            method=request.method,
            url=target_url,
            params=request.query_params,
            headers=headers,
            **body_kwargs,
        )
    except httpx.TimeoutException:
        return Response(
            content='{"detail":"Service timeout"}',
            status_code=504,
            media_type="application/json",
        )
    # except httpx.RequestError:
    #     return Response(
    #         content='{"detail":"Service unavailable"}',
    #         status_code=503,
    #         media_type="application/json",
    #     )

    except httpx.RequestError as exc:
        logger.warning("Proxy error: %s: %s", type(exc).__name__, exc)
        return Response(
            content='{"detail":"Service unavailable"}',
            status_code=503,
            media_type="application/json",
        )

    response = Response(
        content=upstream.content,
        status_code=upstream.status_code,
    )

    # multi_items сохраняет все заголовки, в том числе несколько Set-Cookie
    for key, value in upstream.headers.multi_items():
        if key.lower() not in SKIP_RESPONSE_HEADERS:
            response.headers.append(key, value)

    return response
