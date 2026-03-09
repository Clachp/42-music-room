## Build server with Docker
```docker compose -f docker-compose.yml --env-file ./backend/.env up --build -d```

http://localhost:4000

## Run Prisma Studio
From backend service container run :

```npx prisma studio --port 5555 --browser none```

Then acces in browser : 
http://localhost:5555

## Stop and reset

After docker compose down, clean system :

```docker system prune -af --volumes ```