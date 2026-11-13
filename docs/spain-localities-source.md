# Catálogo municipal oficial de España para Piki

El [JSON UTF-8 completo](/home/ubuntu/piki-audit/data/spain-localities.json) contiene **8.132 municipios**, con códigos municipales únicos de cinco dígitos, nombres oficiales, provincia, población y alias trazables. Incluye las 50 provincias y las ciudades autónomas de Ceuta y Melilla. Coincide íntegramente con el total y con todos los recuentos provinciales publicados por el INE. No se ha investigado provincia por provincia: se han utilizado los ficheros nacionales completos. [1] [2]

Comprobado y descargado el **11 de noviembre de 2026**, sin modificar repositorios de aplicaciones ni Git. Autor: Manus AI.

## Fuente y versiones

La fuente principal de códigos y denominaciones es el [fichero nacional completo `diccionario26.xlsx`](https://www.ine.es/daco/daco42/codmun/diccionario26.xlsx), enlazado expresamente por el INE como «Fichero completo». Su referencia es el **1 de enero de 2026** y su fecha de publicación es el **4 de febrero de 2026**. El INE explica que contiene todos los municipios según su inscripción en el Registro de Entidades Locales y que los primeros dos dígitos del código identifican la provincia y los siguientes tres, el municipio. El sexto dígito de control no se incorpora al campo `code`. [1]

Se aplicaron por código los **15 cambios de denominación** publicados en la página de modificaciones de 2026, hasta la fecha de consulta. Se preservaron los nombres anteriores como alias. Esta página no contenía altas ni bajas municipales en el momento de la descarga. Por ejemplo, `17118` pasa de «Palamós» a «Palamós i Sant Joan» y `36008` de «Cangas» a «Cangas de Morrazo». [3]

La población municipal oficial más reciente publicada en esta operación del INE sigue siendo la referida al **1 de enero de 2025**, publicada el **11 de diciembre de 2025**. Se descargó el [ZIP nacional `pobmun.zip`](https://www.ine.es/pob_xls/pobmun.zip), enlazado en el detalle municipal, y se extrajo `pobmun/pobmun25.xlsx`. Es el fichero de año más reciente incluido en el ZIP. No se ha confundido una estimación de población de otra operación estadística con las cifras oficiales municipales del Padrón. [4] [5]

El JSON utiliza `sourceUrl: "https://www.ine.es/daco/daco42/codmun/diccionario26.xlsx"` y `populationYear: 2025`. El esquema solicitado permite un único `sourceUrl`; la procedencia complementaria de población y cambios de nombre queda documentada aquí y en el fichero de validación.

## Validaciones ejecutadas

Los **8.132 códigos** y sus nombres de enero de 2026 coinciden uno a uno entre `diccionario26.xlsx` y el segundo original oficial `26codmun.xlsx`. Los dígitos de control de ambos ficheros también coinciden. El nombre de la única hoja de `diccionario26.xlsx` es `dic25`, pero su encabezado indica 2026: el extractor verifica el año del encabezado, no infiere el año a partir del nombre de la hoja. [1]

El conjunto de códigos municipales del fichero de población de 2025 coincide exactamente con el conjunto del catálogo de 2026. Hay **cero códigos duplicados**, **cero códigos de longitud incorrecta** y **cero poblaciones nulas**. La población de cada municipio coincide con su fila original, todos los valores son enteros no negativos y todas las filas cumplen `POB25 = HOMBRES + MUJERES`. La suma de las filas nacionales es **49.114.494 habitantes**; es un cálculo sobre el fichero original, no una cifra estimada.

El catálogo contiene **275 municipios con población estrictamente superior a 30.000 habitantes**. La comparación de solo lectura con `/home/ubuntu/piki-customer/client/src/lib/spanishMunicipalitiesOver30k.ts` confirma que los 275 códigos y las 275 poblaciones coinciden exactamente. La lista parcial existente no se utilizó para construir el catálogo nacional.

Los recuentos por cada código provincial, los cambios de nombre aplicados, las cuatro diferencias de nombre entre el fichero de población de 2025 y el catálogo de enero de 2026, las huellas SHA-256 y todos los resultados de validación se guardaron en [spain-localities-validation.json](/home/ubuntu/piki-audit/data/spain-localities-validation.json). El archivo original `cod_num_muni_provincia_ccaa.htm` permite comprobar también los recuentos provinciales contra la publicación oficial. [2]

Se ejecutó de nuevo el extractor sin descargar ni cambiar los originales: produjo un JSON idéntico byte por byte. SHA-256 del JSON:

```text
caadc980a77eeea9ee5b0e2a30b56f198d801162ca0c00b231f4dfaa33d79780
```

## Nombres, alias y orden para el buscador

El campo `name` conserva la denominación oficial de enero de 2026, salvo los cambios oficiales de 2026 aplicados por código. No se sustituyen nombres por traducciones supuestas ni nombres comerciales. Se conserva la notación del INE, incluidos acentos, nombres bilingües separados por `/` y artículos finales separados por coma.

Hay **869 alias en 717 municipios**. Solo se incluyen denominaciones anteriores explícitas de los originales oficiales, las formas individuales que ya aparecen separadas por `/` y la presentación de un artículo final antepuesto al nombre. Esta última es una transformación de escritura, no una nueva denominación geográfica: «Coruña, A» produce «A Coruña» y «Hospitalet de Llobregat, L'» produce «L'Hospitalet de Llobregat». «Alacant/Alicante» produce las formas literales «Alacant» y «Alicante». No se separan nombres por guiones, no se inventan exónimos y no se añaden variantes sin tildes como si fueran nombres oficiales. Los municipios sin variantes respaldadas conservan `aliases: []`.

Se eliminan alias duplicados por igualdad textual y se preserva Unicode en normalización NFC. El catálogo se ordena de forma determinista por nombre con comparación independiente de configuración regional, insensible a acentos y mayúsculas para el orden, con el código como desempate. La salida mantiene los acentos originales. Este orden es suficiente para navegación nacional reproducible; no pretende replicar exactamente todas las reglas de colación españolas ni proporciona un motor de búsqueda.

## Reproducción y originales conservados

El [extractor reutilizable](/home/ubuntu/piki-audit/scripts/extract_spain_localities.py) procesa exclusivamente fuentes oficiales y falla ante cambios inesperados en encabezados, códigos, recuentos, población o altas/bajas, en vez de completar datos mediante suposiciones. Requiere Python con `requests`, `openpyxl` y `beautifulsoup4`.

Para reproducir el mismo catálogo utilizando los originales ya guardados:

```bash
python3 /home/ubuntu/piki-audit/scripts/extract_spain_localities.py \
  --as-of 2026-11-11 \
  --compare-over30k /home/ubuntu/piki-customer/client/src/lib/spanishMunicipalitiesOver30k.ts
```

La comparación con la lista existente es opcional. `--download` vuelve a descargar los originales oficiales. El extractor está fijado expresamente a códigos de 2026 y población de 2025; para un año posterior debe revisarse esa configuración y las fuentes. La página de modificaciones y la dirección del ZIP son recursos vivos: una descarga futura no garantiza las mismas huellas. Para reproducción histórica debe utilizarse la copia original conservada.

En `/home/ubuntu/piki-audit/sources/` quedan los originales [diccionario26.xlsx](/home/ubuntu/piki-audit/sources/diccionario26.xlsx), [26codmun.xlsx](/home/ubuntu/piki-audit/sources/26codmun.xlsx), [pobmun.zip](/home/ubuntu/piki-audit/sources/pobmun.zip), [pobmun25.xlsx](/home/ubuntu/piki-audit/sources/pobmun25.xlsx), [cod_provincia.htm](/home/ubuntu/piki-audit/sources/cod_provincia.htm), [cod_num_muni_provincia_ccaa.htm](/home/ubuntu/piki-audit/sources/cod_num_muni_provincia_ccaa.htm) y [codmun_anual.htm](/home/ubuntu/piki-audit/sources/codmun_anual.htm). También se conservan las páginas oficiales HTML que documentan la publicación del catálogo, la publicación de población y el enlace de descarga nacional. Sus URL, tamaños y huellas están en el fichero de validación.

## Limitaciones que deben preservarse

Este es un **catálogo municipal completo**, no un nomenclátor de todas las aldeas, barrios, núcleos o entidades de población de España. La existencia de un municipio en el catálogo no acredita disponibilidad de locales, clientes ni cobertura comercial de Piki. La población es de 2025 aunque las denominaciones estén actualizadas con las modificaciones oficiales de 2026. Los alias no constituyen una lista exhaustiva de nombres históricos o variantes lingüísticas; se limitan a las formas respaldadas por los originales utilizados.

## Referencias

[1]: https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736177031&menu=ultiDatos&idp=1254734710990 "INE: relación de municipios y códigos a 1 de enero de 2026"
[2]: https://www.ine.es/daco/daco42/codmun/cod_num_muni_provincia_ccaa.htm "INE: número de municipios por provincias, comunidades e islas"
[3]: https://www.ine.es/daco/daco42/codmun/codmun_anual.htm "INE: modificaciones de municipios desde el 1 de enero de 2026"
[4]: https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736177011&menu=resultados&idp=1254734710990 "INE: cifras oficiales de población de los municipios españoles"
[5]: https://www.ine.es/dynt3/inebase/es/index.htm?padre=525 "INE: detalle municipal y descarga nacional pobmun.zip"
