## SETUP BACKEND

1. create .env
2. install bun : ```curl -fsSL https://bun.com/install | bash```
3. update bashrc : ``` source ~/.bashrc ```
4. lancer `bun install` depuis serv/backend
5. lancer `bunx prisma generate` depuis serv/backend
5. lancer `docker compose up --build` depuis serv

# SETUP FRONTEND

1. install dependencies : ``` bun install ```
2. start frontend in dev mode : ``` bun dev ```

Le serveur sera lancé depuis
http://localhost:4000

6. creer un shell dans le container docker backend et lancer : 
    `bunx prisma db push`

## After a change in schema.prisma

From host : 

```bunx prisma generate ```

From backend service container run :

```bunx prisma db push ```


## Run Prisma Studio
From backend service container run :

```bun studio``` 


Then acces in browser : 
http://localhost:5555

## Swagger doc

http://localhost:4000/docs

## Loadtests

Once the loadtest container is running, from serv/ folder 

create testing data 
```bash loadtest/seed.sh```

run the ramp-up
```bash loadtest/rampup.sh```

check the results file in loadtest/results

## Stop and reset

After docker compose down, clean system :

```docker system prune -af --volumes ```