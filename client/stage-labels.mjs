// Planner-only terms shared across the order editor and the run history.
const translations={
 en:['Optimizer order','Rounds','Drag to reorder.','Each stage starts from the best layout so far. The time budget covers all rounds.','Remove stage','Original','Input layout','Unchanged','Facility changes','Added buildings','Round','Invalid optimizer sequence'],
 de:['Reihenfolge der Optimierer','Runden','Zum Sortieren ziehen.','Jeder Schritt beginnt mit dem bisher besten Layout. Das Zeitbudget gilt für alle Runden zusammen.','Schritt entfernen','Original','Ausgangslayout','Unverändert','Gebäudewechsel','Hinzugefügte Gebäude','Runde','Ungültige Reihenfolge'],
 fr:['Ordre des optimiseurs','Cycles','Faites glisser pour réordonner.','Chaque étape reprend le meilleur plan obtenu. Le temps imparti couvre tous les cycles.','Supprimer l’étape','Original','Plan initial','Sans changement','Changement de bâtiments','Bâtiments ajoutés','Cycle','Séquence incorrecte'],
 es:['Orden de optimización','Rondas','Arrastra para cambiar el orden.','Cada etapa parte del mejor diseño obtenido. El tiempo se reparte entre todas las rondas.','Quitar etapa','Original','Diseño inicial','Sin cambios','Cambios de edificios','Edificios añadidos','Ronda','Secuencia no válida'],
 it:['Ordine degli ottimizzatori','Cicli','Trascina per riordinare.','Ogni fase parte dal miglior progetto ottenuto. Il tempo è ripartito tra tutti i cicli.','Rimuovi fase','Originale','Progetto iniziale','Invariato','Sostituzione edifici','Edifici aggiunti','Ciclo','Sequenza non valida'],
 'pt-BR':['Ordem de otimização','Rodadas','Arraste para reordenar.','Cada etapa parte do melhor layout encontrado. O tempo é dividido entre todas as rodadas.','Remover etapa','Original','Layout inicial','Sem alterações','Troca de edifícios','Edifícios adicionados','Rodada','Sequência inválida'],
 pl:['Kolejność optymalizacji','Rundy','Przeciągnij, aby zmienić kolejność.','Każdy etap zaczyna się od najlepszego dotąd układu. Limit czasu obejmuje wszystkie rundy.','Usuń etap','Oryginalny','Układ początkowy','Bez zmian','Zmiana budynków','Dodane budynki','Runda','Nieprawidłowa sekwencja'],
 ru:['Порядок оптимизации','Циклы','Перетащите для сортировки.','Каждый этап начинается с лучшего найденного плана. Время делится между всеми циклами.','Удалить этап','Исходный','Начальный план','Без изменений','Замена зданий','Добавленные здания','Цикл','Неверная последовательность'],
 ja:['最適化の順序','反復回数','ドラッグして並べ替えます。','各段階はそれまでの最良の配置から始まります。制限時間は全反復で共有されます。','段階を削除','オリジナル','初期配置','変更なし','施設の入れ替え','追加した建物','反復','最適化の順序が無効です'],
 ko:['최적화 순서','반복 횟수','드래그하여 순서를 변경하세요.','각 단계는 지금까지 찾은 최적의 배치에서 시작합니다. 제한 시간은 모든 회차에 나누어 사용합니다.','단계 삭제','기본','초기 배치','변경 없음','시설 교체','추가된 건물','회차','잘못된 최적화 순서'],
 'zh-CN':['优化顺序','轮数','拖动可调整顺序。','每个阶段从当前最佳布局继续优化。所有轮次共用搜索时间。','移除阶段','原版','初始布局','保持原方案','生产与服务设施调整','新增建筑','轮次','优化顺序无效'],
 'zh-TW':['最佳化順序','輪數','拖曳可調整順序。','每個階段從目前最佳配置繼續最佳化。所有輪次共用搜尋時間。','移除階段','原版','初始配置','保留原方案','生產與服務設施調整','新增建築','輪次','最佳化順序無效']
}
export const stageLabels=id=>Object.fromEntries(translations.en.map((k,i)=>[k,translations[id][i]]))
