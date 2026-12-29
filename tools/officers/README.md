# 関ヶ原の武将データ検査

公開前に、信頼済みの main から取得したこのディレクトリを使い、リポジトリのルートで実行します。失敗した場合は送信を止めて原因を確認してください。

```sh
sh tools/officers/preflight.sh "$(git write-tree)"
sh tools/officers/preflight.sh HEAD
```

前者はステージ済みの内容、後者はコミット済みの内容を検査します。直接 push すると Pages の公開が始まるため、検査したコミットと同じものを送信してください。簡易確認には `python3 -I tools/officers/guard.py .` も使えます。

顔・髪・装備や表示経路を意図して更新する場合は、候補のソースをローカルでコミットし、変更対象と比較画像を確認します。作業ツリーと候補コミットが一致している状態で次を実行します。

```sh
python3 -I tools/officers/guard.py . --propose "$(git rev-parse HEAD)" > proposed.json
git diff --no-index tools/officers/manifest.json proposed.json
```

差分のある場合は git diff が終了コード 1 を返します。意図した変更だけであることを確認した後に限り、台帳を明示的に更新し、独立したコミットにして再検査します。候補から検査スクリプトと台帳の両方を無条件に取り込まないでください。

検査は登録済みのコード区間、参照、頭と手のデータ、部隊定義、肖像を照合します。実際のカメラ位置や画質によるモデルの切り替わりは、別途画面で確認してください。
