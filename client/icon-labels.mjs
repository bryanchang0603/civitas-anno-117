// First-visit prompts use the same 12 locales as the game catalog.
const labels={
 en:[
  'Use Anno 117 icons?',
  'Choose ui.rda from your game folder to see building and population icons in the planner.',
  'Civitas reads the file on this device. Nothing is uploaded.',
  'No thanks, use text labels',
  'You can add icons later from Game icons.',
  'Continue in the background',
  'No icons imported. Choose ui.rda from the maindata folder or continue with labels.',
  'Icons are available in this tab only.'
 ],
 de:[
  'Symbole aus Anno 117 verwenden?',
  'Wähle ui.rda im Spielordner aus, um Gebäude- und Bevölkerungssymbole im Planer anzuzeigen.',
  'Civitas liest die Datei auf diesem Gerät. Es wird nichts hochgeladen.',
  'Nein danke, Text verwenden',
  'Du kannst die Symbole später unter „Spielgrafiken“ hinzufügen.',
  'Im Hintergrund fortfahren',
  'Keine Symbole importiert. Wähle ui.rda aus dem Ordner maindata oder verwende Text.',
  'Die Symbole sind nur in diesem Tab verfügbar.'
 ],
 fr:[
  'Utiliser les icônes d’Anno 117 ?',
  'Choisissez ui.rda dans le dossier du jeu pour afficher les icônes des bâtiments et des classes de population.',
  'Civitas lit le fichier sur cet appareil. Aucune donnée n’est envoyée.',
  'Non merci, garder le texte',
  'Vous pouvez ajouter les icônes plus tard dans « Icônes du jeu ».',
  'Continuer en arrière-plan',
  'Aucune icône importée. Choisissez ui.rda dans le dossier maindata ou gardez le texte.',
  'Les icônes sont disponibles uniquement dans cet onglet.'
 ],
 es:[
  '¿Usar los iconos de Anno 117?',
  'Elige ui.rda en la carpeta del juego para ver los iconos de edificios y clases de población en el planificador.',
  'Civitas lee el archivo en este dispositivo. No se sube nada.',
  'No, gracias. Usar texto',
  'Puedes añadirlos más tarde desde «Iconos del juego».',
  'Continuar en segundo plano',
  'No se importaron iconos. Elige ui.rda en la carpeta maindata o continúa con texto.',
  'Los iconos solo están disponibles en esta pestaña.'
 ],
 it:[
  'Usare le icone di Anno 117?',
  'Scegli ui.rda nella cartella del gioco per vedere le icone degli edifici e dei ceti sociali nel pianificatore.',
  'Civitas legge il file su questo dispositivo. Nessun dato viene inviato.',
  'No grazie, usa il testo',
  'Puoi aggiungere le icone in seguito da “Icone di gioco”.',
  'Continua in background',
  'Nessuna icona importata. Scegli ui.rda nella cartella maindata o continua con il testo.',
  'Le icone sono disponibili solo in questa scheda.'
 ],
 'pt-BR':[
  'Usar os ícones de Anno 117?',
  'Escolha ui.rda na pasta do jogo para ver os ícones dos edifícios e das classes de população no planejador.',
  'O Civitas lê o arquivo neste dispositivo. Nenhum dado é enviado.',
  'Não, usar apenas texto',
  'Você pode adicionar os ícones depois em “Ícones do jogo”.',
  'Continuar em segundo plano',
  'Nenhum ícone foi importado. Escolha ui.rda na pasta maindata ou continue com texto.',
  'Os ícones só estão disponíveis nesta aba.'
 ],
 pl:[
  'Użyć ikon z Anno 117?',
  'Wybierz plik ui.rda z folderu gry, aby wyświetlić ikony budynków i grup ludności w planerze.',
  'Civitas odczytuje plik na tym urządzeniu. Żadne dane nie są wysyłane.',
  'Nie, dziękuję. Użyj etykiet',
  'Ikony można dodać później w sekcji „Ikony gry”.',
  'Kontynuuj w tle',
  'Nie zaimportowano ikon. Wybierz plik ui.rda z folderu maindata lub użyj etykiet.',
  'Ikony są dostępne tylko w tej karcie.'
 ],
 ru:[
  'Использовать значки Anno 117?',
  'Выберите ui.rda в папке игры, чтобы увидеть в планировщике значки зданий и групп населения.',
  'Civitas читает файл на этом устройстве. Данные никуда не отправляются.',
  'Нет, оставить подписи',
  'Добавить значки можно позже в разделе «Значки игры».',
  'Продолжить в фоновом режиме',
  'Значки не импортированы. Выберите ui.rda в папке maindata или продолжите с подписями.',
  'Значки доступны только в этой вкладке.'
 ],
 ja:[
  'Anno 117 のアイコンを使いますか？',
  'ゲームのフォルダーから ui.rda を選ぶと、建物と住民階級のアイコンをプランナーに表示できます。',
  'ファイルはこの端末で読み取ります。データは送信されません。',
  'アイコンは使わず、文字で表示する',
  '後から「ゲームアイコン」で追加できます。',
  'バックグラウンドで続行',
  'アイコンを読み込めませんでした。maindata フォルダーの ui.rda を選ぶか、文字表示で続けてください。',
  'アイコンはこのタブでのみ使用できます。'
 ],
 ko:[
  'Anno 117 아이콘을 사용할까요?',
  '게임 폴더의 ui.rda 파일을 선택하면 건물 및 주민 계층 아이콘이 플래너에 표시됩니다.',
  '파일은 이 기기에서만 읽으며 외부로 전송하지 않습니다.',
  '아니요, 글자로 표시할게요',
  '나중에 ‘게임 아이콘’에서 추가할 수 있습니다.',
  '백그라운드에서 계속',
  '아이콘을 가져오지 못했습니다. maindata 폴더의 ui.rda를 선택하거나 글자 표시로 계속하세요.',
  '이 탭에서만 아이콘을 사용할 수 있습니다.'
 ],
 'zh-CN':[
  '使用《纪元 117》的游戏图标？',
  '选择游戏目录中的 ui.rda 文件，即可在规划器中显示建筑和居民阶层图标。',
  'Civitas 只在本机读取文件，不会上传任何内容。',
  '不需要，使用文字标记',
  '之后也可以在「游戏图标」中导入。',
  '在后台继续导入',
  '未能导入图标。请选择 maindata 文件夹中的 ui.rda，或继续使用文字标记。',
  '图标仅在当前标签页中可用。'
 ],
 'zh-TW':[
  '使用《美麗新世界 117》的遊戲圖示？',
  '選擇遊戲目錄中的 ui.rda 檔案，即可在規劃器中顯示建築和居民階級圖示。',
  'Civitas 只會在此裝置上讀取檔案，不會上傳任何內容。',
  '不需要，使用文字標記',
  '之後也可以在「遊戲圖示」中匯入。',
  '在背景繼續匯入',
  '未能匯入圖示。請選擇 maindata 資料夾中的 ui.rda，或繼續使用文字標記。',
  '圖示僅在目前的分頁中可用。'
 ]
}
export const iconLabels=id=>Object.fromEntries(labels.en.map((key,i)=>[key,labels[id][i]]))
