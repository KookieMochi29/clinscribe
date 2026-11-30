# Builds the ClinScribe website only. The Appwrite functions are not run by Docker.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Public values only: Vite writes them into the browser bundle.
ARG VITE_APPWRITE_ENDPOINT
ARG VITE_APPWRITE_PROJECT_ID
ARG VITE_USE_SAMPLE_DATA
# With no settings at all, build the made-up-data version so the app still opens.
RUN if [ -z "$VITE_APPWRITE_ENDPOINT$VITE_APPWRITE_PROJECT_ID$VITE_USE_SAMPLE_DATA" ]; then export VITE_USE_SAMPLE_DATA=true; echo "No Appwrite settings: building with sample data"; fi; npm run build

FROM nginx:1-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
