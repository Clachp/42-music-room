## SETUP

1. create .env
2. Ajouter la variable d'env DATABASE_URL dans le .bashrc (puis faire `source .bashrc`)
    Commande a ajouter dans le .bashrc : 
        export DATABASE_URL=postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@<container_name>:<db_port>/<POSTGRES_DB>?schema=public

3. lancer `npm install` depuis serv/backend
4. lancer `npx prisma generate` depuis serv/backend
5. lancer `docker compose up --build` depuis serv

Le serveur sera lancé depuis
http://localhost:4000

6. creer un shell dans le container docker backend et lancer : 
    `npx prisma db push`

## After a change in schema.prisma

From host : 

```npx prisma generate ```

From backend service container run :

```npx prisma db push ```


## Run Prisma Studio
From backend service container run :

```npx prisma studio --port 5555 --browser none```

Then acces in browser : 
http://localhost:5555

## Stop and reset

After docker compose down, clean system :

```docker system prune -af --volumes ```