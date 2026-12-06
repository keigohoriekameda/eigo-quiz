# 英単語2500マスター Pre・Vercel Preview

Pre Lv.1 の単元1「数（1～20）」と単元2「曜日・月・日付」を、各20問ずつ試します。教員が対象の教材コミットを承認すると、その単元を生徒が開けます。四択で18問以上正解すると合格し、誤答を復習できます。解答は単元と生徒ごとに保存するため、再ログイン後は別の端末でも続きから始められます。試用中は同じ教材コミットのURLを使います。

## 専用Supabaseの初期設定

1. 東京リージョンに新しい試用専用Supabaseを用意します。SQL Editorを開く前にプロジェクト名と参照IDを確認します。新規作成の費用は組織のプランと空き枠に応じて確認してください。[Supabaseの料金](https://supabase.com/pricing)
2. 空の試用プロジェクトの SQL Editor で [pre-preview-schema.sql](./pre-preview-schema.sql) を1回実行します。Skyline互換の4テーブルと、承認・進捗・セッション用の3テーブル、接続先の識別用テーブルを作成します。
3. Authentication の設定でユーザーによる新規登録を無効にし、Authentication → Users → Add user → Create new user で下表の3名を作成します。それぞれ固有の試用パスワードを設定し、Auto Confirm Userを選びます。パスワードは管理者のパスワード保管先に保存します。
4. 同じ試用プロジェクトの SQL Editor で [pre-preview-fixtures.sql](./pre-preview-fixtures.sql) を実行して、架空の生徒2名に利用権限を与え、架空の教員1名を有効にします。

| 役割 | Supabase Authのメール | ログイン時の入力 |
| --- | --- | --- |
| 生徒01 | `pilot-student-01@pre-pilot.example.test` | `pilot-student-01` |
| 生徒02 | `pilot-student-02@pre-pilot.example.test` | `pilot-student-02` |
| 教員 | `pilot-teacher@pre-pilot.example.test` | `pilot-teacher@pre-pilot.example.test` |

## 専用VercelプロジェクトのPreview

1. 開発ブランチをチェックアウトした Git リポジトリから `node pre-trial/stage-web.mjs ../eigo-pre-preview` を実行します。出力先には新規ディレクトリを指定します。Git HEAD の最初の40問を検査し、教材コミットと一緒にサーバー側へ同梱します。
2. 専用の独立したVercelプロジェクトを用意し、出力先をそのプロジェクトにリンクします。既存プロジェクトへのリンクや Git の自動本番配信を避けるため、専用プロジェクトに Git 連携は設定しません。環境変数を Preview にだけ登録し、Vercelのシステム環境変数を有効にします。

| 変数 | 値 |
| --- | --- |
| `PRE_TRIAL_SUPABASE_REF` | 試用専用の20文字のプロジェクト参照ID |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<試用プロジェクト参照ID>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 同じ試用プロジェクトの `sb_publishable_…` キー |
| `SUPABASE_SECRET_KEY` | 同じ試用プロジェクトの `sb_secret_…` キー。VercelのPreviewの機密変数に設定 |
| `AUTH_INTERNAL_EMAIL_DOMAIN` | `pre-pilot.example.test` |
| `PRE_SKYLINE_PRODUCT_CODE` | `eigo-pre-pilot` |
| `VERCEL_ENV` | Vercelが自動で設定する `preview` |

3. Preview のアクセス保護を有効にしたうえで、出力先から `vercel deploy` を実行し、Deployment の環境が Preview であることを確認します。校内端末のVercelアカウント有無に合わせて、許可した利用者だけがPreviewを開ける設定を選びます。[Vercel Deployment Protection](https://vercel.com/docs/deployment-protection)
4. `/teacher` で教員として2単元を確認します。まず1単元を承認し、生徒には未承認の単元が開けないことを確認してから、残りの単元も承認します。生徒にはURLのトップまたは `/student` を案内します。

## 実機確認

- Windows（Edge または Chrome）で試用生徒01として単元1に入り、1問以上解いてログアウトします。
- iPad Safariで同じ試用生徒01としてログインし、次の問題から再開します。20問中18問を正解し、結果が合格、復習が誤答2問になっていることを確認します。続けて単元2も開きます。
- ログアウトして試用生徒02で入り、生徒01の履歴や途中の問題が表示されないことを確認します。画面に保持するセッションは再読み込みで破棄され、サーバー側のセッションは4時間で失効します。

## Skyline互換の認証

生徒は共通IDを trim・小文字化して内部メールに変換し、Supabase Authでパスワードを検証します。有効なプロフィール、製品、期限内の利用権限を確認します。教員は管理者メールとパスワードで認証し、有効な管理者レコードを照会します。アプリのセッションはトークンのハッシュだけを保存します。各リクエストで権限を再確認し、ログアウトでセッションを削除します。共有契約のテーブルはアプリから読み取り専用です。

[Skyline生徒認証](https://github.com/keigohoriekameda/skyline-learning-check/blob/main/src/lib/auth/student.ts) · [製品の利用権限](https://github.com/keigohoriekameda/skyline-learning-check/blob/main/src/lib/auth/productAccess.ts) · [Skyline教員認証](https://github.com/keigohoriekameda/skyline-learning-check/blob/main/src/lib/auth/teacher.ts) · [Supabase APIキー](https://supabase.com/docs/guides/getting-started/api-keys)
