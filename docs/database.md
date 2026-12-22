# База данных CineMatch

## Применение схемы

Запустите проект из корня репозитория. Сервис `migrate` стартует после готовности PostgreSQL и завершает работу после проверки всех миграций.

```powershell
docker compose up -d --no-recreate db migrate
docker compose wait migrate
docker compose logs migrate
```

Добавляйте изменения отдельными файлами `NNN_название.sql` в `db/migrations`, например `002_add_example.sql`. Используйте трёхзначный номер, строчные латинские буквы, цифры и подчёркивания. Применённые файлы сохраняйте под исходными именами и в исходном виде. Сервис читает файлы по порядку номера и пропускает записи из `public.schema_migrations`.

Все ожидающие миграции и записи о них выполняются в одной транзакции под блокировкой PostgreSQL. В файлах миграций оставляйте управление транзакцией сервису `migrate`. При ошибке вся текущая попытка откатывается, а `docker compose wait migrate` сообщает о сбое.

На локальном томе CineMatch, где `001` ранее применили вручную, в журнал внесена запись о проверенной схеме. Для других томов с ручным применением нужно сначала сверить их фактическую схему с миграцией и зарегистрировать подтверждённый файл в журнале. Чистый том применяет `001` автоматически.

## Тестовые данные

После запуска БД и завершения миграций выполните из корня репозитория:

```powershell
docker compose run --rm seed
```

[`db/seed.sql`](../db/seed.sql) добавляет начальные жанры и тестовые аккаунты из `frontend/mocks/genres.json` и `users.json`. Он выполняется одной транзакцией и вставляет только отсутствующие записи. У тестовых аккаунтов стабильные UUID и маркер `!cinematch-seed-no-login`. Фильмы и связанные данные загружаются отдельным импортом каталога.

## Импорт каталога

[Порядок импорта и проверки](../ml/README.md) описывает пилот, полную загрузку и карту MovieLens. Миграция `004_catalog_import.sql` добавляет устойчивую привязку URL источника к существующему `movies.id` и позволяет оставить описание или постер пустыми. Жанры добавляются к существующим связям. Оценки пользователей сайта по-прежнему хранятся в `ratings`.

## Перенос каталога

Архив [cinematch-catalog.dump](../db/cinematch-catalog.dump) содержит схему PostgreSQL 16, журнал миграций, страны, жанры, фильмы, связи с жанрами, ссылки просмотра и привязки источников. Архив сохраняет ID и последовательности. Таблицы аккаунтов, сессий, пользовательских оценок, жанровых предпочтений и списков создаются пустыми.

На новом компьютере из корня проекта запустите только сервис базы с настроенным `.env`. Восстанавливайте архив в пустую базу. В командах ниже `cinematch` — стандартные значения имени базы и пользователя. Для других настроек используйте свои `POSTGRES_DB` и `POSTGRES_USER`.

```powershell
docker compose up -d --wait db
docker compose cp ./db/cinematch-catalog.dump db:/tmp/cinematch-catalog.dump
docker compose exec -T db pg_restore -U cinematch -d cinematch --no-owner --no-privileges --exit-on-error --single-transaction /tmp/cinematch-catalog.dump
docker compose up -d --build
```

Для внешнего PostgreSQL создайте пустую базу и используйте локальный `pg_restore` с адресом сервера.

```powershell
pg_restore --host db.example.org --username cinematch --dbname cinematch --no-owner --no-privileges --exit-on-error --single-transaction ./db/cinematch-catalog.dump
```

Гибридные рекомендации используют файл `ml/artifacts/movielens_similarity.npz` из проекта. Локальные копии затронутых записей хранятся отдельно в `db/local-backups`.

## Связи и ограничения

- У фильма внутренний числовой `id`. Публичный `slug` уникален и сохраняет строки вроде `interstellar` из `films.json`. Ссылки на фильм в БД используют его числовой ID. Частичный уникальный индекс разрешает заполнить `featured_year` только у одного фильма во всём каталоге.
- `movies.country_code` — необязательный внешний ключ на `countries.code`. Русское название хранится в `countries.name_rus`. Для нового кода сначала добавьте запись в справочник. Страну, на которую ссылается фильм, удалить нельзя.
- В `ratings`, `favorites` и `watch_later` составной PK `(user_id, movie_id)` обеспечивает уникальность пары в каждой таблице. Списки независимы. Удаление пользователя или фильма каскадно удаляет его строки из этих трёх таблиц.
- В `movie_genres` и `user_genres` составные PK обеспечивают уникальность пар. Удаление фильма удаляет его связи с жанрами, удаление пользователя удаляет его предпочтения. Удаление жанра запрещено, пока есть хотя бы одна связь с фильмом или пользователем (`RESTRICT`). В `movie_genres` позиции также уникальны в пределах фильма.
- `watch_links` связывает фильм с нулём или несколькими ссылками. Удаление фильма каскадно удаляет его ссылки. Сочетание `(movie_id, region_code, url)` уникально. Источник и время проверки обязательны. Ссылки на главные страницы платформ из моков служат тестовыми примерами и не загружаются в БД.
- `ratings.value` имеет тип `SMALLINT` и ограничение `CHECK` на диапазон `1–10`. Будущий Backend проверяет целочисленность входного значения до приведения типа и при замене оценки обновляет `updated_at`. Средняя оценка вычисляется по актуальным голосам и округляется до одного знака при отображении. При отсутствии оценок среднее равно `NULL`.
- `users.email` хранится в нижнем регистре, без крайних пробельных символов и с ограничением уникальности. Backend сохраняет в `users.password_hash` хеш Argon2id. Аккаунты с маркером `!cinematch-seed-no-login` не могут войти.
- `auth_sessions` хранит хеш токена cookie, ссылку на пользователя и время истечения. Выход удаляет текущую сессию. При удалении пользователя его сессии удаляются каскадно.
- При известной `release_date` её год должен совпадать с `release_year`. Для признака новизны используется точная дата. Если известен только год, новизна остаётся неопределённой.

Внешний рейтинг независим от голосов CineMatch. В требованиях выбор показателя для фильтра и сортировки отмечен как открытый, а в дизайне для них указан внешний рейтинг. Схема поддерживает это правило, сохраняя `external_rating` отдельно. [Требования](requirements.md) · [Решения](decisions.md) · [Дизайн](design.md)

### Индексы

| Индекс или группа                                                                                           | Назначение                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Индексы PK и `UNIQUE`                                                                                       | Обеспечивают уникальность `slug`, email, позиций и пар. Индексы составных PK покрывают поиск по первой колонке. Уникальный индекс `watch_links` покрывает поиск по фильму и региону |
| `movies_single_featured_idx`, `genres_name_lower_idx`                                                       | Ограничивают редакционный выбор одной строкой и обеспечивают уникальность названий жанров без учёта регистра                                                                        |
| `movies_release_year_idx`, `movies_country_code_idx`, `movies_external_rating_idx`, `movies_popularity_idx` | Поддерживают фильтры и сортировки каталога. Индексы внешнего рейтинга и популярности соответствуют сортировке по убыванию с пропусками в конце                                      |
| Индексы по `movie_id` у `ratings`, `favorites`, `watch_later`                                               | Ускоряют поиск и каскадное удаление по фильму. Индекс оценок используется при вычислении среднего по фильму                                                                         |
| Индексы по `genre_id` у `movie_genres`, `user_genres`                                                       | Поддерживают поиск по жанру и проверку ссылок перед удалением жанра                                                                                                                 |

## Поле Frontend → колонка БД

| Поле Frontend или мока              | Колонка или представление                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Фильм `id`                          | `movies.slug`. Внутренний `movies.id` генерирует БД                                                                                   |
| `title`, `description`, `poster`    | `movies.title`, `movies.description`, `movies.poster`                                                                                 |
| `year`, `featuredYear`              | `movies.release_year`, `movies.featured_year`. `movies.release_date` учитывает точную дату, если она известна                         |
| `country`                           | `movies.country_code → countries.code → countries.name_rus`. При `NULL` поле отсутствует                                            |
| Фильм `genres[]`                    | `movie_genres.movie_id`, `movie_genres.genre_id`, `movie_genres.position` и `genres.name`                                             |
| Справочник `genres.json`            | `genres.name`, `genres.position`                                                                                                      |
| `externalRating`, `popularity`      | `movies.external_rating`, `movies.popularity`                                                                                         |
| `averageRating`                     | `AVG(ratings.value)` по `movie_id`, вычисляется при чтении                                                                            |
| `services[].name`, `services[].url` | `watch_links.provider_name`, `watch_links.url` для подтверждённых ссылок фильма в регионе `RU`                                        |
| Аккаунт `name`, `email`             | `users.name`, `users.email`. Тестовые строковые ID пользователей сопоставляются с `users.id` типа UUID при отдельном тестовом импорте |
| Аккаунт `genres[]`                  | `user_genres.user_id`, `user_genres.genre_id` и `genres.name`                                                                         |
| `ratings{}`                         | `ratings.user_id`, `ratings.movie_id`, `ratings.value`. Ключ словаря разрешается через `movies.slug`                                  |
| `favorites[]`                       | `favorites.user_id`, `favorites.movie_id`. Строковый ID фильма разрешается через `movies.slug`                                        |
| `watchLater[]`                      | `watch_later.user_id`, `watch_later.movie_id`. Строковый ID фильма разрешается через `movies.slug`                                    |

## ER-диаграмма

[Открыть актуальную ER-диаграмму в Mermaid Live](https://mermaid.live/edit#pako:eJy9VctOGzEU_RXL64DygDBkXbEBVd2wqSJFbsaZWMwj8niA8JASKGVBJX4lBFIQgfAL9h_12skkM5MhVFXVIKTYvvfcc18np7gZ2BTXMOWfGHE48eo-go8XHDIaorOztbXgdHpqONTncFdDdSyf5IscyZG6QPKXHMhX1VM3dTz1ndm956v6cqhu5aN2Q6qP1HdAG6ufgDiA_6cYJgopn6NwIpjvxADqAkyH8kmHn6gfwORVPi880-STrvJNTiDWpboGgNE77qnALXIYcCbivB_A_84EH0MOBmGIgP-jvFM9nRH8TeQon0kGa6iuwPZhmsYqlBShIyKa7YZLBOVTmAlU41mOwe1B3QCxWWJvgDSBWr9oA9XLZ7QEluEE_m_wvQ93z7ls9CE1GEPgcAcuvZjHB-ORA5Cuis5jBGfonLqGVHWzntTtynyYf7A0pzA1feA2jjudcj-dnvTnG3OYLxCz0Zfdxa2gxwKFbuSg_eytYMKli7vQI66rETh1KQlpo0sJXzzbUOv5kznU8ef9vb04nzmsTcMmZx3BAj_z0glC6FfmshlEvuDdhl7nHMg5qxYlIuLUNrRmhgU0rTjs46x_E9VDUOcBgmoNzLaNweQ-iehHHuWsiSA45T5xG9M9y4kdW3aCTuQSWIBuxug8NRiJXgBh6sBo5jXDJ55OVF3qedA0jYbA3iDgP5KPyGz5SJNHZoTu9SDrVZCDJLs4BlSV6WLPG3yeHPcEqSgCOu8xylxRjzB3eWQ6JAyPAm432iRsJ96YR0NBvI44QU0OjYI2EZFik1LT5amdPhtyBbSzu5yl8VxlMC9DfmkTCznSmqOuUvqd6WgsvdnqmaXPIfFRFvMpPiRuRGfih0pIyzIqFVM7lKhl1LHzarmQ43_FLxmU2PZyyKTe_regSYn906Ar5yWdjBHbDwU0m8XO0k5weLKBTc4aRdz9u3mEH9X58oOAvaZX32Bz6sC4G93Myn0Q8SbNL_QhKFqLJWuNC9jhzMY1wSNawCB5sPtwxKY0dSzaFPLC-lfJJvxA89A-HeJ_DQIvduNB5LRxrUXckJpHXDvFx7hmba9bpcrmdqm6UbVK5WqpgLu4Vi4W1ytWeWNrs7pVtErFavW8gE8MXHF9yypXLMsqVysVC56r578B6p_lvg) · [Первоначальный вариант со строковым ID](https://mermaid.live/edit#pako:eNrFVctO20AU_ZXRrFOUBzVu1lU3oKqbbipL0TS-JKP6pfE4haZICX0tqMSvhECKRYj5hTt_VI0dBxs79KFKzW4895455z5OxrTv20C7FMRzzgaCuZawPEIIcf0Rh5B8_PjkiT_OTr0BeAJC0iUWxRhvcYELdUrwB85wpSbqzKJ59jpyW7aa4lyd47VOJGpK1GeMcam-4y3O8BbjDCgHi0IQGyzBJPcGOYw6xRnOMdY0EvUVF7jCmzy_KqOYjHeY4FJ9Ut9wlumoBSg9fshGvuAyr8EVJniREliq8wxjTjDGa7xQE60NV5jgYhubB2hz9QUTvMrEPI5TIvWeyf6w5zAJIgNK1Cne4BJneKXOcJ7Lu1MTTNQUb3WAmmxjVYF7wEtN8Q5jNcUEb7Yw0ofSsMzVGV5gnIr5vZGpgShXR6tZ4JXuovqmTtPGxeq8PDm1yrj3rjLDaqqm6gyX971_ADHOz_on4UgSbpNX-5WvkksHil9DlzkO9yQR4AALoXcMTBQDbCZhc5keLPry9cHBfWU24DaEfcEDyX2vchf4oQRR-dz3I0-K455e81rgDb9DYDISYKcE16ENktUcV2Tdw0RNCK5wRvAGZ-n2LTHByzKmF7kgeJ_AkQThMaeX7V3t-3ls4AeRwwSXx5Wwk2I_1jNR6gf3JAxAbGmJx1wtXX3SE6Jpp06zwoTgBS7wmqQesNBiSDpUl3q89YrgrMw1fyfwQ66bQF7v13Is-V11crLrlGyDvNiveyHNfTxkQ6JeWmFFFtoL1JeSy26pbrbGJcpRxO1HKlv5CC7jTqEy9xPKwvC9L-zekIXD0i13IZTMDeQH0hfAJNg9Jmv55QZeZZgaRm3BflXzzQaMmBPB2kBJi2h7J63mgz0scI0C-zGu9_b-L9kWCTDb3v580cf_C4Gihf8JgV_sQJ3I1NJLb7zlA93S-rndqKtRHgh_xG0QvdrhjoTzd_tGMN6YCybaQWv8XcCA-17q1ZW70I9EH7Y1YgSCH_JqL2iDDgS3aVeKCBrUBeEyfaRjHWRROQQXLKr_DW0m3lnU8k5ogwbMe-P7bp4m_GgwpN1D5oSQXtLumB7Rrvlsx2x1nj5rGbuG2WobrQY9pt12s7nTMdu7e0-NvabZahrGSYN-SOGaO3tmu2OaZtvodExjr2mc_ARIHCUv)

Все поля обязательны, кроме явно помеченных `NULL`. Связи многие ко многим представлены таблицами с составными PK.

```mermaid
erDiagram
    countries |o--o{ movies : "страна производства"
    movies ||--o{ movie_genres : "имеет жанры"
    genres ||--o{ movie_genres : "связан с фильмами"
    users ||--o{ ratings : "ставит оценки"
    movies ||--o{ ratings : "получает оценки"
    users ||--o{ favorites : "добавляет в избранное"
    movies ||--o{ favorites : "входит в избранное"
    users ||--o{ watch_later : "откладывает просмотр"
    movies ||--o{ watch_later : "входит в список"
    users ||--o{ user_genres : "выбирает жанры"
    users ||--o{ auth_sessions : "входит в аккаунт"
    genres ||--o{ user_genres : "входит в предпочтения"
    movies ||--o{ watch_links : "имеет ссылки"

    movies {
        bigint id PK
        text slug UK
        text title
        smallint release_year
        date release_date "NULL"
        text description
        text poster
        text country_code FK "NULL"
        smallint featured_year "NULL, один выбор на каталог"
        numeric external_rating "NULL"
        numeric popularity "NULL"
    }
    countries {
        text code PK
        text name_rus
    }
    genres {
        integer id PK
        text name "уникально без учета регистра"
        integer position UK
    }
    users {
        uuid id PK
        text name
        text email UK
        text password_hash
        timestamptz created_at
    }
    auth_sessions {
        bytea token_hash PK
        uuid user_id FK
        timestamptz created_at
        timestamptz expires_at
    }
    movie_genres {
        bigint movie_id PK, FK
        integer genre_id PK, FK
        integer position "уникально в пределах фильма"
    }
    ratings {
        uuid user_id PK, FK
        bigint movie_id PK, FK
        smallint value "от 1 до 10"
        timestamptz updated_at
    }
    favorites {
        uuid user_id PK, FK
        bigint movie_id PK, FK
        timestamptz added_at
    }
    watch_later {
        uuid user_id PK, FK
        bigint movie_id PK, FK
        timestamptz added_at
    }
    user_genres {
        uuid user_id PK, FK
        integer genre_id PK, FK
    }
    watch_links {
        bigint id PK
        bigint movie_id FK
        text provider_name
        text url "уникально в пределах фильма и региона"
        text region_code
        text source
        timestamptz verified_at
    }
```
