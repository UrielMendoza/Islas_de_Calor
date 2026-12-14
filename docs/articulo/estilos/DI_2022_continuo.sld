<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor xmlns="http://www.opengis.net/sld" xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" xmlns:gml="http://www.opengis.net/gml" version="1.0.0">
  <UserLayer>
    <sld:LayerFeatureConstraints><sld:FeatureTypeConstraint/></sld:LayerFeatureConstraints>
    <sld:UserStyle>
      <sld:Name>DI_2022_continuo</sld:Name>
      <sld:Title>DI de Thom · continuo 12–34</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:RasterSymbolizer>
            <sld:ChannelSelection><sld:GrayChannel><sld:SourceChannelName>1</sld:SourceChannelName></sld:GrayChannel></sld:ChannelSelection>
            <sld:ColorMap type="ramp">
              <sld:ColorMapEntry color="#2b83ba" quantity="12.0" label="12.0 °C" opacity="1"/>
              <sld:ColorMapEntry color="#abdda4" quantity="16.4" label="16.4 °C" opacity="1"/>
              <sld:ColorMapEntry color="#ffffbf" quantity="20.8" label="20.8 °C" opacity="1"/>
              <sld:ColorMapEntry color="#fdae61" quantity="25.2" label="25.2 °C" opacity="1"/>
              <sld:ColorMapEntry color="#d7191c" quantity="29.6" label="29.6 °C" opacity="1"/>
              <sld:ColorMapEntry color="#7f0000" quantity="34.0" label="34.0 °C" opacity="1"/>
            </sld:ColorMap>
          </sld:RasterSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </UserLayer>
</StyledLayerDescriptor>
