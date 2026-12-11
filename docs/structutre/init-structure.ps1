$directories = @(
    # Identity Service
    "services/identity-service/app/api",
    "services/identity-service/app/models",
    "services/identity-service/app/schemas",
    "services/identity-service/app/repositories",
    "services/identity-service/app/services",

    # Calendar Service
    "services/calendar-service/app/api",
    "services/calendar-service/app/models",
    "services/calendar-service/app/schemas",
    "services/calendar-service/app/repositories",
    "services/calendar-service/app/services",

    # News Service
    "services/news-service/app/api",
    "services/news-service/app/models",
    "services/news-service/app/schemas",
    "services/news-service/app/repositories",
    "services/news-service/app/services/news",
    "services/news-service/app/services/recommendation",
    "services/news-service/app/services/adaptation",
    "services/news-service/app/integrations/rss",
    "services/news-service/app/integrations/ai",
    "services/news-service/app/tasks",

    # Frontend
    "frontend",

    # Infrastructure
    "infra/nginx",
    "infra/docker"
)

$files = @(
    "services/identity-service/app/main.py",
    "services/identity-service/Dockerfile",

    "services/calendar-service/app/main.py",
    "services/calendar-service/Dockerfile",

    "services/news-service/app/main.py",
    "services/news-service/Dockerfile",

    "docker-compose.yml",
    "README.md"
)

# Create directories
foreach ($directory in $directories) {
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
}

# Create empty files
foreach ($file in $files) {
    if (-not (Test-Path $file)) {
        New-Item -ItemType File -Path $file | Out-Null
    }
}

Write-Host "Project structure created successfully!" -ForegroundColor Green
