// Labels in the planner itself. The linked worked example is available in English and Chinese.
const copy={
 en:['How Civitas works','Plan an Anno 117 city, check production and service coverage, and optimize housing for population or income.','Try the warehouse example'],
 de:['So funktioniert Civitas','Plane eine Stadt in Anno 117, prüfe die Reichweite von Produktions- und Dienstleistungsgebäuden und optimiere Wohnviertel für mehr Einwohner oder Einkommen.','Lagerhausbeispiel ausprobieren (EN)'],
 fr:['Comment utiliser Civitas','Planifiez une ville dans Anno 117, vérifiez la portée des bâtiments de production et des services et optimisez les logements pour augmenter la population ou les revenus.','Essayer l’exemple de l’entrepôt (EN)'],
 es:['Cómo funciona Civitas','Planifica una ciudad en Anno 117, comprueba la cobertura de la producción y los servicios y optimiza las viviendas para aumentar la población o los ingresos.','Probar el ejemplo del almacén (EN)'],
 it:['Come funziona Civitas','Progetta una città in Anno 117, verifica la copertura di produzione e servizi e ottimizza le abitazioni per aumentare la popolazione o le entrate.','Prova l’esempio del magazzino (EN)'],
 'pt-BR':['Como funciona o Civitas','Planeje uma cidade em Anno 117, confira a cobertura de produção e serviços e otimize as residências para aumentar a população ou a renda.','Testar o exemplo do armazém (EN)'],
 pl:['Jak działa Civitas','Zaplanuj miasto w Anno 117, sprawdź zasięg produkcji i usług oraz zoptymalizuj zabudowę, aby zwiększyć liczbę mieszkańców lub dochód.','Wypróbuj przykład z magazynem (EN)'],
 ru:['Как работает Civitas','Планируйте город в Anno 117, проверяйте охват производства и услуг и оптимизируйте застройку для роста населения или дохода.','Открыть пример со складом (EN)'],
 ja:['Civitas の使い方','Anno 117 の都市を計画し、生産施設や公共サービスの範囲を確認して、人口や収入を増やすための住宅配置を探せます。','倉庫の例を試す（英語）'],
 ko:['Civitas 사용법','Anno 117 도시를 설계하고 생산 및 서비스 범위를 확인한 뒤 인구나 수입을 늘리도록 주택 배치를 최적화하세요.','창고 예시 체험하기 (영어)'],
 'zh-CN':['Civitas 使用指南','规划《纪元 117》的城市，查看生产建筑和公共服务的覆盖范围，并优化住宅布局以增加人口或收入。','试试仓库覆盖示例'],
 'zh-TW':['Civitas 使用指南','規劃《美麗新世界 117》的城市，查看生產建築和公共服務的涵蓋範圍，並調整住宅配置以增加人口或收入。','試試倉庫範例（簡體中文）']
}
export const guideLabels=id=>Object.fromEntries(copy.en.map((key,i)=>[key,copy[id][i]]))
