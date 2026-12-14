<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor xmlns="http://www.opengis.net/sld" xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" xmlns:gml="http://www.opengis.net/gml" version="1.0.0">
  <UserLayer>
    <sld:LayerFeatureConstraints><sld:FeatureTypeConstraint/></sld:LayerFeatureConstraints>
    <sld:UserStyle>
      <sld:Name>DI_2022_clases</sld:Name>
      <sld:Title>DI de Thom · clases</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:RasterSymbolizer>
            <sld:ChannelSelection><sld:GrayChannel><sld:SourceChannelName>1</sld:SourceChannelName></sld:GrayChannel></sld:ChannelSelection>
            <sld:ColorMap type="intervals">
              <sld:ColorMapEntry color="#2b83ba" quantity="21.0" label="Sin disconfort" opacity="1"/>
              <sld:ColorMapEntry color="#abdda4" quantity="24.0" label="Menos del 50 % siente disconfort" opacity="1"/>
              <sld:ColorMapEntry color="#ffffbf" quantity="27.0" label="Más del 50 % siente disconfort" opacity="1"/>
              <sld:ColorMapEntry color="#fdae61" quantity="29.0" label="La mayoría sufre disconfort" opacity="1"/>
              <sld:ColorMapEntry color="#d7191c" quantity="32.0" label="Todos sufren estrés térmico severo" opacity="1"/>
              <sld:ColorMapEntry color="#7f0000" quantity="99" label="Emergencia médica" opacity="1"/>
            </sld:ColorMap>
          </sld:RasterSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </UserLayer>
</StyledLayerDescriptor>
