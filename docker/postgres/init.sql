-- PostgreSQL initialization script
-- Creates the trackpilot database and user

CREATE USER trackpilot WITH PASSWORD 'trackpilot123';
CREATE DATABASE trackpilot OWNER trackpilot;
GRANT ALL PRIVILEGES ON DATABASE trackpilot TO trackpilot;
