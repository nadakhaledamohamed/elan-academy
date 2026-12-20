# Builds the API into a small image for hosts that run containers (Render, Fly.io, a VPS).
# Build from this folder:  docker build -t taliah-api PremiumAcademy.API
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY PremiumAcademy.API.csproj .
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_NOLOGO=true
# The image's built-in unprivileged account: the API never runs as root.
USER $APP_UID
EXPOSE 8080
# Render tells the container which port to listen on through PORT; elsewhere 8080 is used.
ENTRYPOINT ["/bin/sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-8080} exec dotnet PremiumAcademy.API.dll"]
