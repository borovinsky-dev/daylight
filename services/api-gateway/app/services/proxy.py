import httpx

from fastapi import Request, Response


async def proxy_request(
    request: Request,
    target_url: str,
    json_body: dict | None = None,
) -> Response:
    client: httpx.AsyncClient = request.app.state.http_client

    headers = dict(request.headers)

    headers.pop("host", None)
    headers.pop("content-length", None)
    headers.pop("connection", None)

    response = await client.request(
        method=request.method,
        url=target_url,
        params=request.query_params,
        headers=headers,
        json=json_body,
    )

    excluded_headers = {
        "content-encoding",
        "content-length",
        "transfer-encoding",
        "connection",
    }

    response_headers = {
        key: value
        for key, value in response.headers.items()
        if key.lower() not in excluded_headers
    }

    return Response(
        content=response.content,
        status_code=response.status_code,
        headers=response_headers,
    )
